"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { calculateSubject, type SubjectConfig } from "@/lib/grading";
import {
  auditTenant,
  dateOnly,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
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
    newExamHref = `/exams/${created.id}`;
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
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId, deletedAt: null },
      include: { markingOptions: { orderBy: { order: "asc" } } },
    });
    if (!subject || subject.classId !== exam.classId) {
      return { error: "The subject does not belong to the exam's class." };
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

export async function deleteExamSubject(
  _prev: FormState,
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
        const hasAny = Object.values(row.marks).some(
          (value) => value != null && Number.isFinite(value),
        );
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
          Object.entries(row.marks).map(([key, marks]) => ({ key, marks })),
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
            marks: row.marks[component.componentKey] ?? null,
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

  await prisma.exam.update({
    where: { id: examId },
    data: { [flag]: value },
  });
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
        const marks = row.marks == null ? null : Number(row.marks);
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
