"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  dateOnly,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  tenantOwns,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, ...paths: string[]) {
  for (const path of paths) revalidatePath(`/t/${slug}/${path}`);
}

/**
 * Chooses the students who sit a model test. Only model tests list students
 * one by one; every other exam takes its class roster.
 */
export async function saveExamStudents(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ModelTestExams", "edit");
    const examId = text(formData, "examId");
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
      select: { id: true, classId: true, category: true },
    });
    if (!exam) return { error: "Model test not found." };
    if (exam.category !== "MODEL_TEST") {
      return { error: "Students are chosen for a model test only." };
    }

    const studentIds = [
      ...new Set(formData.getAll("studentIds").map(String).filter(Boolean)),
    ].slice(0, 5000);
    if (studentIds.length > 0) {
      // The chosen students must be active students of the test's class.
      const found = await prisma.student.count({
        where: {
          projectId: session.projectId,
          classId: exam.classId,
          deletedAt: null,
          id: { in: studentIds },
        },
      });
      if (found !== studentIds.length) {
        return { error: "Choose students of the test's class." };
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.examStudent.deleteMany({
        where: { projectId: session.projectId, examId: exam.id },
      });
      if (studentIds.length > 0) {
        await tx.examStudent.createMany({
          data: studentIds.map((studentId) => ({
            projectId: session.projectId,
            examId: exam.id,
            studentId,
          })),
        });
      }
    });
    await auditTenant(session, "SET_STUDENTS", "Exam", exam.id, {
      students: studentIds.length,
    });
    revalidate(session.projectSlug, `exams/${exam.id}`, "exams", "model-tests");
    return {
      success:
        studentIds.length === 0
          ? "Cleared the student list; the test now takes its class roster."
          : `${studentIds.length} student(s) will sit the model test.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

type SubjectForExam = {
  id: string;
  fullMark: Prisma.Decimal;
  overallPassMark: Prisma.Decimal;
  passingType: "OVERALL" | "INDIVIDUAL";
  order: number;
  houseId: string | null;
  group: string | null;
  status: boolean;
  teacherId: string | null;
  teacherIds: Prisma.JsonValue;
  components: Array<{
    componentKey: string;
    label: string;
    totalMark: Prisma.Decimal;
    passMark: Prisma.Decimal;
    convertTo: Prisma.Decimal | null;
    convertPass: Prisma.Decimal | null;
    includeClassTest: boolean;
    order: number;
  }>;
};

/** Copies one configured exam subject into another exam. */
async function copyExamSubject(
  tx: Prisma.TransactionClient,
  projectId: string,
  targetExamId: string,
  source: SubjectForExam,
  subjectId: string,
) {
  const created = await tx.examSubject.create({
    data: {
      projectId,
      examId: targetExamId,
      subjectId,
      fullMark: source.fullMark,
      overallPassMark: source.overallPassMark,
      passingType: source.passingType,
      order: source.order,
      houseId: source.houseId,
      group: source.group as never,
      status: source.status,
      teacherId: source.teacherId,
      teacherIds: source.teacherIds ?? Prisma.DbNull,
    },
    select: { id: true },
  });
  if (source.components.length > 0) {
    await tx.examSubjectComponent.createMany({
      data: source.components.map((component) => ({
        projectId,
        examSubjectId: created.id,
        componentKey: component.componentKey,
        label: component.label,
        totalMark: component.totalMark,
        passMark: component.passMark,
        convertTo: component.convertTo,
        convertPass: component.convertPass,
        includeClassTest: component.includeClassTest,
        order: component.order,
      })),
    });
  }
  return created.id;
}

/**
 * Adds every active subject of the exam's class that is not yet part of the
 * exam, each with the default components of its marking options.
 */
export async function addAllClassSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const examId = text(formData, "examId");
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
      select: { id: true, classId: true, isCombined: true },
    });
    if (!exam) return { error: "Exam not found." };
    if (exam.isCombined) {
      return { error: "A combined result takes the subjects of the exams it adds up." };
    }

    const [used, subjects] = await Promise.all([
      prisma.examSubject.findMany({
        where: { projectId: session.projectId, examId: exam.id },
        select: { subjectId: true },
      }),
      prisma.subject.findMany({
        where: {
          projectId: session.projectId,
          classId: exam.classId,
          deletedAt: null,
          status: true,
        },
        include: {
          markingOptions: { where: { status: true }, orderBy: { order: "asc" } },
        },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      }),
    ]);
    const usedIds = new Set(used.map((row) => row.subjectId));
    const missing = subjects.filter((subject) => !usedIds.has(subject.id));
    if (missing.length === 0) {
      return { error: "Every subject of the class is already in this exam." };
    }

    const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    let added = 0;
    await prisma.$transaction(async (tx) => {
      for (const [index, subject] of missing.entries()) {
        const options = subject.markingOptions;
        const fullMark = options.length
          ? round2(
              options.reduce(
                (sum, option) => sum + Number(option.convertTo ?? option.totalMark),
                0,
              ),
            )
          : 100;
        const passMark = options.length
          ? round2(
              options.reduce(
                (sum, option) => sum + Number(option.convertPass ?? option.passMark),
                0,
              ),
            )
          : 33;
        const created = await tx.examSubject.create({
          data: {
            projectId: session.projectId,
            examId: exam.id,
            subjectId: subject.id,
            fullMark: fullMark || 100,
            overallPassMark: passMark || 33,
            order: usedIds.size + index,
          },
          select: { id: true },
        });
        const components = options.map((option) => ({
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
        }));
        if (components.length > 0) {
          await tx.examSubjectComponent.createMany({ data: components });
        }
        added += 1;
      }
    });
    await auditTenant(session, "ADD_ALL_SUBJECTS", "Exam", exam.id, { added });
    revalidate(session.projectSlug, `exams/${exam.id}`, "exams");
    return { success: `Added ${added} subject(s) to the exam.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Copies the subjects of another exam of the same class into this one,
 * keeping their mark distribution and teachers. Subjects already here are
 * left alone.
 */
export async function cloneExamSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const examId = text(formData, "examId");
    const sourceExamId = text(formData, "sourceExamId");
    if (!examId || !sourceExamId || examId === sourceExamId) {
      return { error: "Choose another exam to copy from." };
    }
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
      select: { id: true, classId: true, isCombined: true },
    });
    const source = await prisma.exam.findFirst({
      where: { id: sourceExamId, projectId: session.projectId, deletedAt: null },
      include: {
        subjects: {
          include: { components: { orderBy: { order: "asc" } } },
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        },
      },
    });
    if (!exam || !source) return { error: "Exam not found." };
    if (source.classId !== exam.classId) {
      return { error: "Choose an exam of the same class." };
    }
    if (exam.isCombined) {
      return { error: "A combined result takes the subjects of the exams it adds up." };
    }
    const used = await prisma.examSubject.findMany({
      where: { projectId: session.projectId, examId: exam.id },
      select: { subjectId: true },
    });
    const usedIds = new Set(used.map((row) => row.subjectId));
    const copyable = source.subjects.filter((row) => !usedIds.has(row.subjectId));
    if (copyable.length === 0) {
      return { error: "Every subject of that exam is already here." };
    }

    let copied = 0;
    await prisma.$transaction(async (tx) => {
      for (const [index, subject] of copyable.entries()) {
        await copyExamSubject(
          tx,
          session.projectId,
          exam.id,
          { ...subject, order: usedIds.size + index },
          subject.subjectId,
        );
        copied += 1;
      }
    });
    await auditTenant(session, "CLONE_SUBJECTS", "Exam", exam.id, {
      copied,
      from: source.id,
    });
    revalidate(session.projectSlug, `exams/${exam.id}`, "exams");
    return { success: `Copied ${copied} subject(s) from “${source.name}”.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Removes every mark of one exam subject. The subject and its settings stay. */
export async function deleteAllSubjectMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Marks", "delete");
    const examSubjectId = text(formData, "id");
    const examSubject = await prisma.examSubject.findFirst({
      where: { id: examSubjectId, projectId: session.projectId },
      select: { id: true, examId: true, subjectId: true },
    });
    if (!examSubject) return { error: "Exam subject not found." };
    const removed = await prisma.examMark.deleteMany({
      where: {
        projectId: session.projectId,
        examId: examSubject.examId,
        subjectId: examSubject.subjectId,
      },
    });
    if (removed.count === 0) return { error: "There are no marks to delete." };
    await auditTenant(session, "DELETE_MARKS", "ExamMark", examSubject.id, {
      examId: examSubject.examId,
      subjectId: examSubject.subjectId,
      removed: removed.count,
    });
    revalidate(session.projectSlug, `exams/${examSubject.examId}`, "marks", "results");
    return { success: `Deleted ${removed.count} mark(s) of this subject.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Copies an exam of the class into a new one: its subjects with their mark
 * distribution and teachers, and optionally its subject dates and class
 * tests. The copy is a main exam, or a model test when asked.
 */
export async function cloneExam(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let target: string | null = null;
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Exams", "add");
    const sourceExamId = text(formData, "sourceExamId");
    const name = text(formData, "name");
    const category = text(formData, "category") === "MODEL_TEST" ? "MODEL_TEST" : "MAIN";
    if (!sourceExamId || !name) {
      return { error: "Choose the exam to copy and give the copy a name." };
    }
    const source = await prisma.exam.findFirst({
      where: { id: sourceExamId, projectId: session.projectId, deletedAt: null },
      include: {
        subjects: {
          include: { components: { orderBy: { order: "asc" } } },
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        },
        routines: true,
      },
    });
    if (!source) return { error: "Exam not found." };

    let code = optionalText(formData, "code");
    if (code) {
      const taken = await prisma.exam.findFirst({
        where: { projectId: session.projectId, code },
        select: { id: true },
      });
      if (taken) return { error: `Another exam already uses the code ${code}.` };
    } else {
      const prefix = category === "MODEL_TEST" ? "MT" : "EX";
      const year = new Date().getFullYear();
      const count = await prisma.exam.count({ where: { projectId: session.projectId } });
      for (let offset = 1; offset < 10000; offset += 1) {
        const candidate = `${prefix}-${year}-${String(count + offset).padStart(3, "0")}`;
        const exists = await prisma.exam.findFirst({
          where: { projectId: session.projectId, code: candidate },
          select: { id: true },
        });
        if (!exists) {
          code = candidate;
          break;
        }
      }
      if (!code) return { error: "Could not make an exam code for the copy." };
    }

    const created = await prisma.exam.create({
      data: {
        projectId: session.projectId,
        code,
        name,
        classId: source.classId,
        category,
        startDate: dateOnly(formData, "startDate") ?? source.startDate,
        endDate: dateOnly(formData, "endDate") ?? source.endDate,
        closeDate: dateOnly(formData, "closeDate"),
        resultSheetName: optionalText(formData, "resultSheetName") ?? source.resultSheetName,
        isVisible: true,
      },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      for (const subject of source.subjects) {
        await copyExamSubject(tx, session.projectId, created.id, subject, subject.subjectId);
      }
    });

    const sessions = source.subjects.length + 1;
    if (formData.get("copyRoutines") === "on") {
      await prisma.examRoutine.createMany({
        data: source.routines.map((routine) => ({
          projectId: session.projectId,
          examId: created.id,
          subjectId: routine.subjectId,
          examDate: routine.examDate,
          startTime: routine.startTime,
          endTime: routine.endTime,
          roomNo: routine.roomNo,
          houseId: routine.houseId,
          gender: routine.gender,
          religion: routine.religion,
          rollRange: routine.rollRange,
        })),
      });
    }
    if (formData.get("copyClassTests") === "on") {
      const tests = await prisma.classTestExam.findMany({
        where: { projectId: session.projectId, mainExamId: source.id, deletedAt: null },
      });
      if (tests.length > 0) {
        await prisma.classTestExam.createMany({
          data: tests.map((test) => ({
            projectId: session.projectId,
            mainExamId: created.id,
            classId: test.classId,
            houseId: test.houseId,
            subjectId: test.subjectId,
            group: test.group,
            testName: test.testName,
            testDate: test.testDate,
            fullMark: test.fullMark,
            passMark: test.passMark,
            teacherId: test.teacherId,
            teacherIds: test.teacherIds ?? undefined,
            roomNo: test.roomNo,
            startTime: test.startTime,
            endTime: test.endTime,
            status: test.status,
          })),
        });
      }
    }

    await auditTenant(session, "CLONE", "Exam", created.id, {
      from: source.id,
      name,
      subjects: source.subjects.length,
    });
    revalidate(session.projectSlug, "exams");
    void sessions;
    target = `/t/${session.projectSlug}/exams/${created.id}`;
  } catch (error) {
    return { error: errorMessage(error) };
  }
  if (target) redirect(target);
  return { error: "Something went wrong." };
}
