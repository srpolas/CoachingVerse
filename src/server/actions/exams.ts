"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import type { TenantSession } from "@/lib/auth/session";
import { Prisma, type PassingType } from "@prisma/client";
import { calculateSubject, type SubjectConfig } from "@/lib/grading";
import { entryClosedReason } from "@/lib/exam-entry";
import { assertTeacherOwnsSubject } from "@/lib/marks-access";
import { carriedMark } from "@/lib/class-test-carry";
import { loadCarryPercent } from "@/lib/tenant-settings";
import {
  auditTenant,
  bool,
  dateOnly,
  decimal,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  tenantOwns,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, path: string) {
  revalidatePath(`/t/${slug}/${path}`);
}

type ConfiguredSubject = {
  fullMark: Prisma.Decimal;
  overallPassMark: Prisma.Decimal;
  passingType: PassingType;
  components: Array<{
    componentKey: string;
    totalMark: Prisma.Decimal;
    passMark: Prisma.Decimal;
    convertTo: Prisma.Decimal | null;
  }>;
};

function subjectConfig(examSubject: ConfiguredSubject): SubjectConfig {
  return {
    fullMark: Number(examSubject.fullMark),
    overallPassMark: Number(examSubject.overallPassMark),
    passingType: examSubject.passingType,
    components: examSubject.components.map((component) => ({
      key: component.componentKey,
      totalMark: Number(component.totalMark),
      passMark: Number(component.passMark),
      convertTo:
        component.convertTo == null ? null : Number(component.convertTo),
    })),
  };
}

type MarkStore = Prisma.TransactionClient;

/**
 * Recomputes the total, grade and grade point of every saved mark of one exam
 * subject from its component marks and current settings. Returns how many
 * marks were recalculated.
 */
async function regradeExamSubject(
  store: MarkStore,
  examSubjectId: string,
): Promise<number> {
  const examSubject = await store.examSubject.findUnique({
    where: { id: examSubjectId },
    include: { components: { orderBy: { order: "asc" } } },
  });
  if (!examSubject || examSubject.components.length === 0) return 0;

  const config = subjectConfig(examSubject);
  const marks = await store.examMark.findMany({
    where: {
      projectId: examSubject.projectId,
      examId: examSubject.examId,
      subjectId: examSubject.subjectId,
    },
    include: { details: true },
  });
  for (const mark of marks) {
    const result = calculateSubject(
      config,
      mark.details.map((detail) => ({
        key: detail.componentKey,
        marks: detail.marks == null ? null : Number(detail.marks),
      })),
      mark.isAbsent,
    );
    await store.examMark.update({
      where: { id: mark.id },
      data: {
        totalMark: result.totalMark,
        grade: result.grade,
        gradePoint: result.gradePoint,
      },
    });
  }
  return marks.length;
}

async function nextExamCode(projectId: string, category: string): Promise<string> {
  const prefix = category === "MODEL_TEST" ? "MT" : "EX";
  const year = new Date().getFullYear();
  const count = await prisma.exam.count({ where: { projectId } });
  for (let offset = 1; offset < 10000; offset += 1) {
    const code = `${prefix}-${year}-${String(count + offset).padStart(3, "0")}`;
    const exists = await prisma.exam.findFirst({
      where: { projectId, code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `${prefix}-${year}-${Date.now()}`;
}

export async function saveExam(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let newExamHref: string | null = null;
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const classId = text(formData, "classId");
    const category = text(formData, "category") || "MAIN";
    if (!name) return { error: "Exam name is required." };
    if (!classId) return { error: "Select a class." };
    if (!["MAIN", "MODEL_TEST"].includes(category)) {
      return { error: "Invalid exam category." };
    }
    const examClass = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!examClass) return { error: "Select a class." };

    const code =
      optionalText(formData, "code") ??
      (await nextExamCode(session.projectId, category));
    const duplicateCode = await prisma.exam.findFirst({
      where: {
        projectId: session.projectId,
        code,
        ...(id ? { id: { not: id } } : {}),
      },
      select: { id: true },
    });
    if (duplicateCode) {
      return { error: `Another exam already uses the code ${code}.` };
    }
    // A combined (year final) result adds up other exams of the class by weight.
    const isCombined = bool(formData, "isCombined");
    const connected: Array<{ examId: string; weight: number }> = [];
    if (isCombined) {
      for (const item of formData.getAll("connected").map(String)) {
        const [examId, rawWeight] = item.split(":");
        const weight = Number(rawWeight);
        if (!examId || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
          return { error: "Give every added exam a share between 1 and 100." };
        }
        connected.push({ examId, weight });
      }
      if (connected.length === 0) {
        return {
          error:
            "Choose at least one exam for the combined result, or untick “Combined result”.",
        };
      }
      connected.splice(6);
      const linked = await prisma.exam.findMany({
        where: {
          projectId: session.projectId,
          classId,
          deletedAt: null,
          id: { in: connected.map((item) => item.examId), ...(id ? { not: id } : {}) },
        },
        select: { id: true, isCombined: true },
      });
      if (linked.length !== connected.length) {
        return { error: "Every added exam must be another exam of this class." };
      }
      if (linked.some((exam) => exam.isCombined)) {
        return { error: "A combined result cannot add up another combined result." };
      }
      const total = connected.reduce((sum, item) => sum + item.weight, 0);
      if (connected.length >= 2 && Math.abs(total - 100) > 0.001) {
        return { error: "The shares of the added exams must add up to 100." };
      }
    }

    const data = {
      code,
      name,
      classId,
      category: category as "MAIN" | "MODEL_TEST",
      startDate: dateOnly(formData, "startDate"),
      endDate: dateOnly(formData, "endDate"),
      closeDate: dateOnly(formData, "closeDate"),
      resultSheetName: optionalText(formData, "resultSheetName"),
      isVisible: bool(formData, "isVisible"),
      isCombined,
      connectedExamIds: isCombined ? connected : Prisma.DbNull,
    };

    if (id) {
      await requireActionPermission(session, "Exams", "edit");
      const current = await prisma.exam.findFirst({
        where: { id, projectId: session.projectId },
        select: {
          classId: true,
          _count: { select: { marks: true, subjects: true } },
        },
      });
      if (!current) return { error: "Exam not found." };
      // Subjects and marks belong to the students of one class.
      if (
        current.classId !== classId &&
        (current._count.marks > 0 || current._count.subjects > 0)
      ) {
        return {
          error:
            "Remove the exam's subjects before moving it to another class.",
        };
      }
      await prisma.exam.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Exam", id, { name, code });
      revalidate(session.projectSlug, "exams");
      revalidate(session.projectSlug, `exams/${id}`);
      return { success: "Exam saved." };
    }

    const created = await prisma.exam.create({
      data: { projectId: session.projectId, ...data },
    });
    await auditTenant(session, "CREATE", "Exam", created.id, { name, code });
    revalidate(session.projectSlug, "exams");
    newExamHref = `/t/${session.projectSlug}/exams/${created.id}`;
  } catch (error) {
    return { error: errorMessage(error) };
  }
  if (newExamHref) redirect(newExamHref);
  return { success: "Exam saved." };
}

export async function deleteExam(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.exam, id, session.projectId))) {
      return { error: "Exam not found." };
    }
    await prisma.exam.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "Exam", id);
    revalidate(session.projectSlug, "exams");
    return { success: "Exam deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Creates or updates a model test. A model test is an exam with category
 * MODEL_TEST; its students are chosen explicitly rather than by class.
 */
export async function saveModelTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ModelTestExams", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const classId = text(formData, "classId");
    if (!name) return { error: "Exam name is required." };
    if (!classId) return { error: "Select a class." };

    const examClass = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!examClass) return { error: "Select a class." };

    const code =
      optionalText(formData, "code") ??
      (await nextExamCode(session.projectId, "MODEL_TEST"));
    const duplicateCode = await prisma.exam.findFirst({
      where: {
        projectId: session.projectId,
        code,
        ...(id ? { id: { not: id } } : {}),
      },
      select: { id: true },
    });
    if (duplicateCode) {
      return { error: `Another exam already uses the code ${code}.` };
    }

    const data = {
      name,
      code,
      classId,
      category: "MODEL_TEST" as "MODEL_TEST",
      startDate: dateOnly(formData, "startDate"),
      endDate: dateOnly(formData, "endDate"),
      closeDate: dateOnly(formData, "closeDate"),
      resultSheetName: optionalText(formData, "resultSheetName"),
      isVisible: true,
    };

    if (id) {
      await requireActionPermission(session, "ModelTestExams", "edit");
      const current = await prisma.exam.findFirst({
        where: { id, projectId: session.projectId, deletedAt: null },
        select: { category: true },
      });
      if (!current) return { error: "Model test not found." };
      if (current.category !== "MODEL_TEST") {
        return { error: "This exam is not a model test." };
      }
      await prisma.exam.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Exam", id, { name });
      revalidate(session.projectSlug, "exams");
      return { success: "Model test saved." };
    }

    const created = await prisma.exam.create({
      data: { projectId: session.projectId, ...data },
    });
    await auditTenant(session, "CREATE", "Exam", created.id, { name, category: "MODEL_TEST" });
    revalidate(session.projectSlug, "exams");
    return { success: `Model test created (${name}).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Deletes a model test. Same as deleting a regular exam but with the
 * model test permission.
 */
export async function deleteModelTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ModelTestExams", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.exam, id, session.projectId))) {
      return { error: "Model test not found." };
    }
    const exam = await prisma.exam.findFirst({
      where: { id, projectId: session.projectId },
      select: { category: true },
    });
    if (!exam || exam.category !== "MODEL_TEST") {
      return { error: "This exam is not a model test." };
    }
    await prisma.exam.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "Exam", id);
    revalidate(session.projectSlug, "exams");
    return { success: "Model test deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveExamSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const examId = text(formData, "examId");
    const subjectId = text(formData, "subjectId");
    const fullMarkInput = decimal(formData, "fullMark");
    const overallPassInput = decimal(formData, "overallPassMark");
    const passingType = text(formData, "passingType") || "OVERALL";

    if (!examId || !subjectId) return { error: "Select a subject." };
    if (!["OVERALL", "INDIVIDUAL"].includes(passingType)) {
      return { error: "Invalid passing type." };
    }

    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
    });
    if (!exam) return { error: "Exam not found." };
    // Inactive components are left out of new exam setups.
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId, deletedAt: null },
      include: {
        markingOptions: { where: { status: true }, orderBy: { order: "asc" } },
      },
    });
    if (!subject || subject.classId !== exam.classId) {
      return { error: "The subject does not belong to the exam's class." };
    }
    if (subject.markingOptions.length === 0) {
      const defined = await prisma.subjectMarkingOption.count({
        where: { projectId: session.projectId, subjectId },
      });
      if (defined > 0) {
        return {
          error:
            "Every assessment component of this subject is inactive. Enable at least one on the subject page.",
        };
      }
    }

    const existing = await prisma.examSubject.findFirst({
      where: { projectId: session.projectId, examId, subjectId },
    });
    if (existing) {
      return { error: "This subject is already part of the exam." };
    }

    // A blank full mark or pass mark is taken from the components: the sums
    // of their converted totals and converted pass marks.
    const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const defaultFull = subject.markingOptions.reduce(
      (sum, option) => sum + Number(option.convertTo ?? option.totalMark),
      0,
    );
    const defaultPass = subject.markingOptions.reduce(
      (sum, option) => sum + Number(option.convertPass ?? option.passMark),
      0,
    );
    const fullMark =
      Number.isFinite(fullMarkInput) && fullMarkInput > 0
        ? fullMarkInput
        : round2(defaultFull) || 100;
    const overallPassMark =
      Number.isFinite(overallPassInput) && overallPassInput >= 0
        ? overallPassInput
        : round2(defaultPass) || 33;
    if (fullMark <= 0) return { error: "Full mark must be greater than zero." };

    const created = await prisma.examSubject.create({
      data: {
        projectId: session.projectId,
        examId,
        subjectId,
        fullMark,
        overallPassMark,
        passingType: passingType as "OVERALL" | "INDIVIDUAL",
      },
    });

    const components =
      subject.markingOptions.length > 0
        ? subject.markingOptions.map((option) => ({
            projectId: session.projectId,
            examSubjectId: created.id,
            componentKey: option.componentKey,
            label: option.label,
            totalMark: option.totalMark,
            passMark: option.passMark,
            convertTo: option.convertTo,
            convertPass: option.convertPass,
            includeClassTest: option.includeClassTest,
            order: option.order,
          }))
        : [
            {
              projectId: session.projectId,
              examSubjectId: created.id,
              componentKey: "CQ",
              label: "Creative Question",
              totalMark: 70,
              passMark: 23,
              convertTo: 70,
              convertPass: 23,
              includeClassTest: true,
              order: 0,
            },
            {
              projectId: session.projectId,
              examSubjectId: created.id,
              componentKey: "MCQ",
              label: "Multiple Choice",
              totalMark: 30,
              passMark: 10,
              convertTo: 30,
              convertPass: 10,
              includeClassTest: false,
              order: 1,
            },
          ];
    await prisma.examSubjectComponent.createMany({ data: components });
    await auditTenant(session, "CREATE", "ExamSubject", created.id, {
      examId,
      subjectId,
    });
    revalidate(session.projectSlug, `exams/${examId}`);
    return { success: "Subject added to exam." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Edits an exam subject after it was added: full mark, pass rules and the
 * component (mark distribution) rows. Components can be dropped from this
 * exam or added back from the subject; saved marks are kept because their
 * details are keyed by componentKey. Marks already entered are re-graded with
 * the new settings.
 */
export async function saveExamSubjectSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "edit");
    const id = text(formData, "id");
    const fullMark = decimal(formData, "fullMark");
    const overallPassMark = decimal(formData, "overallPassMark");
    const passingType = text(formData, "passingType") || "OVERALL";

    if (!Number.isFinite(fullMark) || fullMark <= 0) {
      return { error: "Full mark must be greater than zero." };
    }
    if (!Number.isFinite(overallPassMark) || overallPassMark < 0) {
      return { error: "Pass mark cannot be negative." };
    }
    if (!["OVERALL", "INDIVIDUAL"].includes(passingType)) {
      return { error: "Invalid passing type." };
    }

    const examSubject = await prisma.examSubject.findFirst({
      where: { id, projectId: session.projectId },
      include: {
        components: { orderBy: { order: "asc" } },
        subject: { include: { markingOptions: { orderBy: { order: "asc" } } } },
      },
    });
    if (!examSubject) return { error: "Exam subject not found." };

    const optionalDecimal = (key: string): number | null => {
      const raw = text(formData, key);
      if (raw === "") return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    };

    const removed = new Set(formData.getAll("remove").map(String));
    const kept = examSubject.components.filter(
      (component) => !removed.has(component.componentKey),
    );

    const components = kept.map((component, index) => {
      const prefix = `component.${component.componentKey}`;
      const total = decimal(formData, `${prefix}.totalMark`, Number(component.totalMark));
      const pass = decimal(formData, `${prefix}.passMark`, Number(component.passMark));
      return {
        projectId: session.projectId,
        examSubjectId: id,
        componentKey: component.componentKey,
        label: text(formData, `${prefix}.label`) || component.label,
        totalMark: Number.isFinite(total) && total >= 0 ? total : Number(component.totalMark),
        passMark: Number.isFinite(pass) && pass >= 0 ? pass : Number(component.passMark),
        convertTo: optionalDecimal(`${prefix}.convertTo`),
        convertPass: optionalDecimal(`${prefix}.convertPass`),
        includeClassTest: formData.get(`${prefix}.includeClassTest`) === "on",
        order: index,
      };
    });

    // A component the subject defines but this exam left out can be added back.
    const addKey = optionalText(formData, "addComponent");
    if (addKey) {
      const option = examSubject.subject.markingOptions.find(
        (candidate) => candidate.componentKey === addKey,
      );
      if (!option) return { error: "Unknown assessment component." };
      if (components.some((component) => component.componentKey === addKey)) {
        return { error: "That component is already part of this exam subject." };
      }
      components.push({
        projectId: session.projectId,
        examSubjectId: id,
        componentKey: option.componentKey,
        label: option.label,
        totalMark: Number(option.totalMark),
        passMark: Number(option.passMark),
        convertTo: option.convertTo == null ? null : Number(option.convertTo),
        convertPass:
          option.convertPass == null ? null : Number(option.convertPass),
        includeClassTest: option.includeClassTest,
        order: components.length,
      });
    }
    if (components.length === 0) {
      return { error: "Keep at least one assessment component." };
    }

    let regraded = 0;
    await prisma.$transaction(async (tx) => {
      await tx.examSubject.update({
        where: { id },
        data: {
          fullMark,
          overallPassMark,
          passingType: passingType as "OVERALL" | "INDIVIDUAL",
        },
      });
      await tx.examSubjectComponent.deleteMany({
        where: { examSubjectId: id, projectId: session.projectId },
      });
      await tx.examSubjectComponent.createMany({ data: components });
      regraded = await regradeExamSubject(tx, id);
    });

    await auditTenant(session, "UPDATE", "ExamSubject", id, {
      fullMark,
      overallPassMark,
      passingType,
      components: components.length,
      regraded,
    });
    revalidate(session.projectSlug, `exams/${examSubject.examId}`);
    revalidate(session.projectSlug, "marks");
    revalidate(session.projectSlug, "results");
    return {
      success:
        regraded > 0
          ? `Subject settings saved. ${regraded} saved mark(s) re-graded.`
          : "Subject settings saved.",
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Recalculates saved marks with the exam's current pass rules. Teachers may
 * re-grade a subject of their own; re-grading a whole exam needs edit access
 * to exams.
 */
export async function regenerateMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const examId = text(formData, "examId");
    const subjectId = optionalText(formData, "subjectId");
    if (subjectId) {
      await requireActionPermission(session, "Marks", "edit");
      const denied = await assertTeacherOwnsSubject(session, subjectId);
      if (denied) return { error: denied };
    } else {
      await requireActionPermission(session, "Exams", "edit");
    }
    if (!(await tenantOwns(prisma.exam, examId, session.projectId))) {
      return { error: "Exam not found." };
    }

    const examSubjects = await prisma.examSubject.findMany({
      where: {
        projectId: session.projectId,
        examId,
        ...(subjectId ? { subjectId } : {}),
      },
      select: { id: true },
    });
    if (examSubjects.length === 0) {
      return { error: "The exam has no subject to re-grade." };
    }

    let marks = 0;
    let subjects = 0;
    await prisma.$transaction(
      async (tx) => {
        for (const examSubject of examSubjects) {
          const count = await regradeExamSubject(tx, examSubject.id);
          marks += count;
          if (count > 0) subjects += 1;
        }
      },
      { timeout: 120_000 },
    );

    await auditTenant(session, "REGRADE", "Exam", examId, { marks, subjects });
    revalidate(session.projectSlug, `exams/${examId}`);
    revalidate(session.projectSlug, "marks");
    revalidate(session.projectSlug, "results");
    revalidate(session.projectSlug, "standings");
    return {
      success:
        marks > 0
          ? `Re-graded ${marks} mark(s) in ${subjects} subject(s).`
          : "No marks have been entered to re-grade.",
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteExamSubject(  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "delete");
    const id = text(formData, "id");
    const examSubject = await prisma.examSubject.findFirst({
      where: { id, projectId: session.projectId },
    });
    if (!examSubject) return { error: "Exam subject not found." };
    await prisma.$transaction([
      prisma.examMark.deleteMany({
        where: {
          projectId: session.projectId,
          examId: examSubject.examId,
          subjectId: examSubject.subjectId,
        },
      }),
      prisma.examSubject.delete({ where: { id } }),
    ]);
    await auditTenant(session, "DELETE", "ExamSubject", id);
    revalidate(session.projectSlug, `exams/${examSubject.examId}`);
    return { success: "Subject removed from exam." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

type MarkRow = {
  studentId: string;
  isAbsent?: boolean;
  marks: Record<string, number | null>;
};

export async function saveMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Marks", "edit");
    const examId = text(formData, "examId");
    const subjectId = text(formData, "subjectId");
    const denied = await assertTeacherOwnsSubject(session, subjectId);
    if (denied) return { error: denied };
    const raw = text(formData, "rows");

    let rows: MarkRow[];
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the mark sheet." };
    }
    if (!Array.isArray(rows)) return { error: "Invalid mark data." };

    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
    });
    if (!exam) return { error: "Exam not found." };
    if (exam.isCombined) {
      return {
        error: "A combined result is calculated from the exams it adds up; enter marks there.",
      };
    }
    const closed = entryClosedReason(exam, session.role);
    if (closed) return { error: closed };

    const examSubject = await prisma.examSubject.findFirst({
      where: { projectId: session.projectId, examId, subjectId },
      include: { components: { orderBy: { order: "asc" } } },
    });
    if (!examSubject) return { error: "Subject is not part of this exam." };
    if (examSubject.components.length === 0) {
      return { error: "Configure assessment components first." };
    }

    const config = subjectConfig(examSubject);

    const studentIds = rows.map((row) => row.studentId);
    const validStudents = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId: exam.classId,
        deletedAt: null,
        id: { in: studentIds },
      },
      select: { id: true },
    });
    const valid = new Set(validStudents.map((student) => student.id));

    let saved = 0;
    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (!valid.has(row.studentId)) continue;
        // Clamp every component to its paper total before grading.
        const sanitized: Record<string, number | null> = {};
        for (const component of examSubject.components) {
          const raw = row.marks[component.componentKey];
          const value = raw == null ? NaN : Number(raw);
          sanitized[component.componentKey] = Number.isFinite(value)
            ? Math.min(Math.max(value, 0), Number(component.totalMark))
            : null;
        }
        const hasAny = Object.values(sanitized).some((value) => value != null);
        const isAbsent = Boolean(row.isAbsent);
        if (!hasAny && !isAbsent) {
          await tx.examMark.deleteMany({
            where: {
              projectId: session.projectId,
              examId,
              subjectId,
              studentId: row.studentId,
            },
          });
          continue;
        }
        const result = calculateSubject(
          config,
          Object.entries(sanitized).map(([key, marks]) => ({ key, marks })),
          isAbsent,
        );

        const mark = await tx.examMark.upsert({
          where: {
            projectId_examId_studentId_subjectId: {
              projectId: session.projectId,
              examId,
              studentId: row.studentId,
              subjectId,
            },
          },
          create: {
            projectId: session.projectId,
            examId,
            studentId: row.studentId,
            subjectId,
            isAbsent,
            totalMark: result.totalMark,
            grade: result.grade,
            gradePoint: result.gradePoint,
          },
          update: {
            isAbsent,
            totalMark: result.totalMark,
            grade: result.grade,
            gradePoint: result.gradePoint,
          },
        });

        await tx.examMarkDetail.deleteMany({
          where: { projectId: session.projectId, examMarkId: mark.id },
        });
        await tx.examMarkDetail.createMany({
          data: examSubject.components.map((component) => ({
            projectId: session.projectId,
            examMarkId: mark.id,
            componentKey: component.componentKey,
            componentId: component.id,
            marks: sanitized[component.componentKey] ?? null,
            isAbsent,
          })),
        });
        saved += 1;
      }
    });

    await auditTenant(session, "SAVE_MARKS", "ExamMark", `${examId}:${subjectId}`, {
      saved,
    });
    revalidate(session.projectSlug, "marks");
    revalidate(session.projectSlug, "results");
    return { success: `Saved ${saved} student mark(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function toggleExamFlag(formData: FormData): Promise<void> {
  const session = await requireActionSession();
  await requireActionPermission(session, "Exams", "edit");
  const examId = text(formData, "examId");
  const flag = text(formData, "flag");
  const value = text(formData, "value") === "true";
  const allowed = [
    "entryDisabled",
    "classTestEntryDisabled",
    "mainResultPublished",
    "classTestResultPublished",
  ];
  if (!allowed.includes(flag)) return;

  const changed = await prisma.exam.updateMany({
    where: { id: examId, projectId: session.projectId },
    data: { [flag]: value },
  });
  // An id from another institution changes nothing.
  if (changed.count === 0) return;
  await auditTenant(session, "FLAG", "Exam", examId, { flag, value });
  revalidatePath(`/t/${session.projectSlug}/exams/${examId}`);
  revalidatePath(`/t/${session.projectSlug}/results`);
}

/**
 * Carries class-test marks into one subject of an exam. Only the class tests
 * linked to this exam for that subject count, and for each student only those
 * for their group and section. Every test is scaled to the full mark of each
 * component flagged "include class test", absent or missing marks count as
 * zero, and the mean is reduced to the percentage set in the class-test
 * settings. Other components keep their entered marks; the subject is then
 * regraded.
 */
export async function applyClassTestMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Marks", "edit");
    const examId = text(formData, "examId");
    const subjectId = text(formData, "subjectId");

    const deniedCarry = await assertTeacherOwnsSubject(session, subjectId);
    if (deniedCarry) return { error: deniedCarry };

    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
      select: {
        id: true,
        classId: true,
        isCombined: true,
        entryDisabled: true,
        closeDate: true,
      },
    });
    if (!exam) return { error: "Exam not found." };
    if (exam.isCombined) {
      return { error: "A combined result has no marks of its own to carry class tests into." };
    }
    const closedForCarry = entryClosedReason(exam, session.role);
    if (closedForCarry) return { error: closedForCarry };

    const examSubject = await prisma.examSubject.findFirst({
      where: { projectId: session.projectId, examId, subjectId },
      include: { components: { orderBy: { order: "asc" } } },
    });
    if (!examSubject) return { error: "Subject is not part of this exam." };
    const carryComponents = examSubject.components.filter(
      (component) => component.includeClassTest,
    );
    if (carryComponents.length === 0) {
      return { error: "No component is flagged to include class test marks." };
    }

    const percent = await loadCarryPercent(session.projectId);
    const tests = await prisma.classTestExam.findMany({
      where: {
        projectId: session.projectId,
        mainExamId: exam.id,
        subjectId,
        deletedAt: null,
      },
      include: { marks: true },
    });
    if (tests.length === 0) {
      return { error: "No class test is linked to this exam for this subject." };
    }

    // The students who sit the subject: the class roster, narrowed to the
    // component's section and group when it has either.
    const students = (await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId: exam.classId,
        status: "ACTIVE",
        deletedAt: null,
        ...(examSubject.houseId ? { houseId: examSubject.houseId } : {}),
        ...(examSubject.group && examSubject.group !== "COMMON"
          ? { group: examSubject.group }
          : {}),
      },
      include: { subjects: { select: { subjectId: true } } },
      orderBy: { roll: "asc" },
    })).filter(
      (student) =>
        student.subjects.length === 0 ||
        student.subjects.some((row) => row.subjectId === subjectId),
    );

    const carryTests = tests.map((row) => ({
      id: row.id,
      group: row.group,
      houseId: row.houseId,
      fullMark: Number(row.fullMark),
    }));
    const carryMarks = tests.flatMap((row) =>
      row.marks.map((mark) => ({
        classTestExamId: row.id,
        studentId: mark.studentId,
        marks: mark.marks == null ? null : Number(mark.marks),
        isAbsent: mark.isAbsent,
      })),
    );

    const existingMarks = await prisma.examMark.findMany({
      where: { projectId: session.projectId, examId, subjectId },
      include: { details: true },
    });
    const existingByStudent = new Map(existingMarks.map((mark) => [mark.studentId, mark]));
    const config = subjectConfig(examSubject);

    let updated = 0;
    await prisma.$transaction(async (tx) => {
      for (const student of students) {
        const who = { id: student.id, houseId: student.houseId, group: student.group };
        const existing = existingByStudent.get(student.id);
        const existingByKey = new Map(
          (existing?.details ?? []).map((detail) => [detail.componentKey, detail.marks]),
        );
        const marks: Record<string, number | null> = {};
        let carries = false;
        for (const component of examSubject.components) {
          if (!component.includeClassTest) {
            marks[component.componentKey] = existingByKey.has(component.componentKey)
              ? Number(existingByKey.get(component.componentKey))
              : null;
            continue;
          }
          const carried = carriedMark(
            carryTests,
            carryMarks,
            who,
            Number(component.totalMark),
            percent,
          );
          if (carried == null) {
            // No linked test counts for this student; leave the component as entered.
            marks[component.componentKey] = existingByKey.has(component.componentKey)
              ? Number(existingByKey.get(component.componentKey))
              : null;
            continue;
          }
          marks[component.componentKey] = carried;
          carries = true;
        }
        // Nothing to write when no test counted and no mark was entered.
        if (!carries && !existing) continue;

        const result = calculateSubject(
          config,
          Object.entries(marks).map(([key, value]) => ({ key, marks: value })),
          existing?.isAbsent ?? false,
        );
        const mark = await tx.examMark.upsert({
          where: {
            projectId_examId_studentId_subjectId: {
              projectId: session.projectId,
              examId,
              studentId: student.id,
              subjectId,
            },
          },
          create: {
            projectId: session.projectId,
            examId,
            studentId: student.id,
            subjectId,
            totalMark: result.totalMark,
            grade: result.grade,
            gradePoint: result.gradePoint,
          },
          update: {
            totalMark: result.totalMark,
            grade: result.grade,
            gradePoint: result.gradePoint,
          },
        });
        await tx.examMarkDetail.deleteMany({
          where: { projectId: session.projectId, examMarkId: mark.id },
        });
        await tx.examMarkDetail.createMany({
          data: examSubject.components.map((component) => ({
            projectId: session.projectId,
            examMarkId: mark.id,
            componentKey: component.componentKey,
            componentId: component.id,
            marks: marks[component.componentKey],
          })),
        });
        updated += 1;
      }
    });

    await auditTenant(session, "APPLY_CLASS_TEST", "ExamMark", `${examId}:${subjectId}`, {
      updated,
      percent,
    });
    revalidate(session.projectSlug, "marks");
    revalidate(session.projectSlug, "results");
    revalidate(session.projectSlug, `exams/${examId}`);
    return { success: `Class-test marks carried into ${updated} student(s) at ${percent}% of the average.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ─── Routines ─────────────────────────────────────────────────────────

export async function deleteRoutine(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ExamRoutines", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.examRoutine, id, session.projectId))) {
      return { error: "Routine entry not found." };
    }
    await prisma.examRoutine.delete({ where: { id } });
    await auditTenant(session, "DELETE", "ExamRoutine", id);
    for (const path of [
      "routines",
      "routines/print",
      "admit-cards",
      "admit-cards/print",
      "admit-cards/tokens",
    ]) {
      revalidate(session.projectSlug, path);
    }
    return { success: "Entry removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
