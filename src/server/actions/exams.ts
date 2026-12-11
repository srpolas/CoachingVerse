"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import type { TenantSession } from "@/lib/auth/session";
import { calculateSubject, type SubjectConfig } from "@/lib/grading";
import {
  auditTenant,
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
  const data = {
    code,
    name,
    classId,
    category: category as "MAIN" | "MODEL_TEST",
    startDate: dateOnly(formData, "startDate"),
    endDate: dateOnly(formData, "endDate"),
  };

  if (id) {
    await requireActionPermission(session, "Exams", "edit");
    if (!(await tenantOwns(prisma.exam, id, session.projectId))) {
      return { error: "Exam not found." };
    }
    await prisma.exam.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Exam", id, { name, code });
      revalidate(session.projectSlug, "exams");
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

export async function saveExamSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const examId = text(formData, "examId");
    const subjectId = text(formData, "subjectId");
    const fullMark = int(formData, "fullMark");
    const overallPassMark = int(formData, "overallPassMark");
    const passingType = text(formData, "passingType") || "OVERALL";

    if (!examId || !subjectId) return { error: "Select a subject." };
    if (!Number.isFinite(fullMark) || fullMark <= 0) {
      return { error: "Full mark must be greater than zero." };
    }
    if (!Number.isFinite(overallPassMark) || overallPassMark < 0) {
      return { error: "Overall pass mark cannot be negative." };
    }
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
 * component (mark distribution) rows. Replacing components keeps saved marks —
 * their details are keyed by componentKey.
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
      include: { components: { orderBy: { order: "asc" } } },
    });
    if (!examSubject) return { error: "Exam subject not found." };

    const optionalDecimal = (key: string): number | null => {
      const raw = text(formData, key);
      if (raw === "") return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    };

    const components = examSubject.components.map((component, index) => {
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
        includeClassTest: component.includeClassTest,
        order: index,
      };
    });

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
    });

    await auditTenant(session, "UPDATE", "ExamSubject", id, {
      fullMark,
      overallPassMark,
      passingType,
    });
    revalidate(session.projectSlug, `exams/${examSubject.examId}`);
    return { success: "Subject settings saved." };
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

/**
 * Teachers may only touch marks for subjects assigned to them. Every other
 * role relies on the module permission alone.
 */
async function assertTeacherOwnsSubject(
  session: TenantSession,
  subjectId: string,
): Promise<string | null> {
  if (session.role !== "TEACHER") return null;
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { teacherId: true },
  });
  if (!user?.teacherId) {
    return "No teacher profile is linked to your account.";
  }
  const assignment = await prisma.subjectTeacher.findFirst({
    where: {
      projectId: session.projectId,
      teacherId: user.teacherId,
      subjectId,
    },
    select: { id: true },
  });
  return assignment ? null : "You can only enter marks for your own subjects.";
}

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
    if (exam.entryDisabled) {
      return { error: "Mark entry is disabled for this exam." };
    }

    const examSubject = await prisma.examSubject.findFirst({
      where: { projectId: session.projectId, examId, subjectId },
      include: { components: { orderBy: { order: "asc" } } },
    });
    if (!examSubject) return { error: "Subject is not part of this exam." };
    if (examSubject.components.length === 0) {
      return { error: "Configure assessment components first." };
    }

    const config: SubjectConfig = {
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

// ─── Class tests ───────────────────────────────────────────────────────

export async function saveClassTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "add");
    const id = optionalText(formData, "id");
    const mainExamId = optionalText(formData, "mainExamId");
    const classId = text(formData, "classId");
    const houseId = optionalText(formData, "houseId");
    const subjectId = text(formData, "subjectId");
    const testName = text(formData, "testName");
    const fullMark = int(formData, "fullMark", 20);
    const passMark = int(formData, "passMark", 8);

    if (!classId || !subjectId) return { error: "Class and subject are required." };
    if (!testName) return { error: "Test name is required." };
    if (fullMark <= 0) return { error: "Full mark must be greater than zero." };

    const testClass = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!testClass) return { error: "Select a class." };
    const testSubject = await prisma.subject.findFirst({
      where: {
        id: subjectId,
        projectId: session.projectId,
        classId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!testSubject) {
      return { error: "The subject does not belong to the selected class." };
    }
    if (houseId) {
      const house = await prisma.house.findFirst({
        where: { id: houseId, projectId: session.projectId, classId },
        select: { id: true },
      });
      if (!house) return { error: "The section does not belong to the selected class." };
    }
    if (mainExamId) {
      const mainExam = await prisma.exam.findFirst({
        where: {
          id: mainExamId,
          projectId: session.projectId,
          classId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!mainExam) return { error: "The main exam does not belong to the selected class." };
    }

    const data = {
      mainExamId,
      classId,
      houseId,
      subjectId,
      testName,
      testDate: dateOnly(formData, "testDate"),
      fullMark,
      passMark,
    };

    if (id) {
      await requireActionPermission(session, "ClassTestExams", "edit");
      if (!(await tenantOwns(prisma.classTestExam, id, session.projectId))) {
        return { error: "Class test not found." };
      }
      await prisma.classTestExam.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "ClassTestExam", id, { testName });
    } else {
      const created = await prisma.classTestExam.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "ClassTestExam", created.id, {
        testName,
      });
    }
    revalidate(session.projectSlug, "class-tests");
    return { success: "Class test saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteClassTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.classTestExam, id, session.projectId))) {
      return { error: "Class test not found." };
    }
    await prisma.classTestExam.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await auditTenant(session, "DELETE", "ClassTestExam", id);
    revalidate(session.projectSlug, "class-tests");
    return { success: "Class test deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveClassTestMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestMarks", "edit");
    const classTestExamId = text(formData, "classTestExamId");
    const raw = text(formData, "rows");

    let rows: Array<{ studentId: string; marks: number | null; isAbsent?: boolean }>;
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the mark sheet." };
    }
    if (!Array.isArray(rows)) return { error: "Invalid mark data." };

    const test = await prisma.classTestExam.findFirst({
      where: {
        id: classTestExamId,
        projectId: session.projectId,
        deletedAt: null,
      },
    });
    if (!test) return { error: "Class test not found." };
    const deniedTest = await assertTeacherOwnsSubject(session, test.subjectId);
    if (deniedTest) return { error: deniedTest };

    const validStudents = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId: test.classId,
        deletedAt: null,
        id: { in: rows.map((row) => row.studentId) },
      },
      select: { id: true },
    });
    const valid = new Set(validStudents.map((student) => student.id));
    let saved = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (!valid.has(row.studentId)) continue;
        const rawMarks = row.marks == null ? NaN : Number(row.marks);
        const marks = Number.isFinite(rawMarks)
          ? Math.min(Math.max(rawMarks, 0), Number(test.fullMark))
          : null;
        if ((marks == null || Number.isNaN(marks)) && !row.isAbsent) {
          await tx.classTestMark.deleteMany({
            where: {
              projectId: session.projectId,
              classTestExamId,
              studentId: row.studentId,
            },
          });
          continue;
        }
        await tx.classTestMark.upsert({
          where: {
            projectId_classTestExamId_studentId: {
              projectId: session.projectId,
              classTestExamId,
              studentId: row.studentId,
            },
          },
          create: {
            projectId: session.projectId,
            classTestExamId,
            studentId: row.studentId,
            marks: marks ?? 0,
            isAbsent: Boolean(row.isAbsent),
          },
          update: {
            marks: marks ?? 0,
            isAbsent: Boolean(row.isAbsent),
          },
        });
        saved += 1;
      }
    });
    await auditTenant(session, "SAVE_MARKS", "ClassTestMark", classTestExamId, {
      saved,
    });
    revalidate(session.projectSlug, "class-tests");
    return { success: `Saved ${saved} mark(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Carries class-test averages into the main exam. Each student's mean
 * percentage across the class tests for this subject is scaled by `percent`
 * and written into the components flagged "include class test"; other
 * components keep their entered marks, then the subject is regraded.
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
    const percent = decimal(formData, "percent", 100);

    const deniedCarry = await assertTeacherOwnsSubject(session, subjectId);
    if (deniedCarry) return { error: deniedCarry };

    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
      return { error: "Percent must be between 1 and 100." };
    }
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
    });
    if (!exam) return { error: "Exam not found." };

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

    const tests = await prisma.classTestExam.findMany({
      where: {
        projectId: session.projectId,
        subjectId,
        classId: exam.classId,
        deletedAt: null,
      },
      include: { marks: true },
    });
    const totals = new Map<string, { sum: number; count: number }>();
    for (const test of tests) {
      const fullMark = Number(test.fullMark);
      if (fullMark <= 0) continue;
      for (const mark of test.marks) {
        if (mark.isAbsent) continue;
        const entry = totals.get(mark.studentId) ?? { sum: 0, count: 0 };
        entry.sum += (Number(mark.marks) / fullMark) * 100;
        entry.count += 1;
        totals.set(mark.studentId, entry);
      }
    }
    if (totals.size === 0) {
      return { error: "No class-test marks found for this subject." };
    }

    const existingMarks = await prisma.examMark.findMany({
      where: { projectId: session.projectId, examId, subjectId },
      include: { details: true },
    });
    const existingByStudent = new Map(existingMarks.map((mark) => [mark.studentId, mark]));

    const config: SubjectConfig = {
      fullMark: Number(examSubject.fullMark),
      overallPassMark: Number(examSubject.overallPassMark),
      passingType: examSubject.passingType,
      components: examSubject.components.map((component) => ({
        key: component.componentKey,
        totalMark: Number(component.totalMark),
        passMark: Number(component.passMark),
        convertTo: component.convertTo == null ? null : Number(component.convertTo),
      })),
    };

    let updated = 0;
    await prisma.$transaction(async (tx) => {
      for (const [studentId, total] of totals) {
        const average = total.sum / total.count;
        const scaled = (average * percent) / 100;
        const existing = existingByStudent.get(studentId);
        const existingByKey = new Map(
          (existing?.details ?? []).map((detail) => [detail.componentKey, detail.marks]),
        );
        const marks: Record<string, number | null> = {};
        for (const component of examSubject.components) {
          marks[component.componentKey] = component.includeClassTest
            ? Math.round(Number(component.totalMark) * (scaled / 100) * 100) / 100
            : existingByKey.has(component.componentKey)
              ? Number(existingByKey.get(component.componentKey))
              : null;
        }
        const result = calculateSubject(
          config,
          Object.entries(marks).map(([key, value]) => ({ key, marks: value })),
          false,
        );
        const mark = await tx.examMark.upsert({
          where: {
            projectId_examId_studentId_subjectId: {
              projectId: session.projectId,
              examId,
              studentId,
              subjectId,
            },
          },
          create: {
            projectId: session.projectId,
            examId,
            studentId,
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
    return { success: `Class-test marks applied to ${updated} student(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ─── Routines / admit cards ────────────────────────────────────────────

export async function saveRoutine(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ExamRoutines", "add");
    const examId = text(formData, "examId");
    const subjectId = optionalText(formData, "subjectId");
    const examDate = dateOnly(formData, "examDate");
    if (!examId || !examDate) return { error: "Exam and date are required." };
    if (!(await tenantOwns(prisma.exam, examId, session.projectId))) {
      return { error: "Exam not found." };
    }
    if (subjectId) {
      const subject = await prisma.subject.findFirst({
        where: { id: subjectId, projectId: session.projectId, deletedAt: null },
        select: { id: true },
      });
      if (!subject) return { error: "Subject not found." };
    }

    const created = await prisma.examRoutine.create({
      data: {
        projectId: session.projectId,
        examId,
        subjectId,
        examDate,
        startTime: optionalText(formData, "startTime"),
        endTime: optionalText(formData, "endTime"),
        roomNo: optionalText(formData, "roomNo"),
      },
    });
    await auditTenant(session, "CREATE", "ExamRoutine", created.id, { examId });
    revalidate(session.projectSlug, "routines");
    return { success: "Routine entry saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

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
    revalidate(session.projectSlug, "routines");
    return { success: "Routine entry removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function generateAdmitCards(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "AdmitCards", "add");
    const examId = text(formData, "examId");
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
    });
    if (!exam) return { error: "Exam not found." };

    const students = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId: exam.classId,
        status: "ACTIVE",
        deletedAt: null,
      },
      orderBy: { roll: "asc" },
    });
    if (students.length === 0) return { error: "No active students in this class." };

    let generated = 0;
    await prisma.$transaction(async (tx) => {
      for (const student of students) {
        await tx.admitCard.upsert({
          where: {
            projectId_examId_studentId: {
              projectId: session.projectId,
              examId,
              studentId: student.id,
            },
          },
          create: {
            projectId: session.projectId,
            examId,
            studentId: student.id,
            cardNumber: `${exam.code}-${String(student.roll).padStart(3, "0")}`,
          },
          update: {},
        });
        await tx.examToken.upsert({
          where: {
            projectId_examId_studentId: {
              projectId: session.projectId,
              examId,
              studentId: student.id,
            },
          },
          create: {
            projectId: session.projectId,
            examId,
            studentId: student.id,
            tokenNumber: String(student.roll).padStart(4, "0"),
          },
          update: {},
        });
        generated += 1;
      }
    });
    await auditTenant(session, "GENERATE", "AdmitCard", examId, { generated });
    revalidate(session.projectSlug, "admit-cards");
    return { success: `Generated ${generated} admit cards and seat tokens.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
