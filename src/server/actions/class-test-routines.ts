"use server";

import { revalidatePath } from "next/cache";
import { Prisma, type GroupType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeTime } from "@/lib/class-tests";
import { parseCalendarDate } from "@/lib/utils";
import {
  auditTenant,
  dateOnly,
  decimal,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  tenantOwns,
  text,
  type FormState,
} from "./tenant-shared";

const GROUPS: GroupType[] = ["COMMON", "SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"];

function revalidate(slug: string, ...paths: string[]) {
  for (const path of paths) revalidatePath(`/t/${slug}/${path}`);
}

type Scope = {
  classId: string;
  mainExamId: string;
  houseId: string | null;
  group: GroupType;
  /** The part of the test name that follows the subject, e.g. "CT-1". */
  suffix: string;
};

const testNamed = (subject: string, suffix: string) => `${subject} ${suffix}`.trim();

async function signedInTeacher(session: { role: string; sub: string; projectId: string }) {
  if (session.role !== "TEACHER") return null;
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { teacherId: true },
  });
  if (!user?.teacherId) {
    throw new Error("No teacher profile is linked to your account.");
  }
  return user.teacherId;
}

/** Teachers assigned to each subject, for tests that take the subject's own teachers. */
async function subjectTeachers(projectId: string, subjectIds: string[]) {
  const rows = await prisma.subjectTeacher.findMany({
    where: { projectId, subjectId: { in: subjectIds } },
    select: { subjectId: true, teacherId: true },
  });
  const bySubject = new Map<string, string[]>();
  for (const row of rows) {
    const list = bySubject.get(row.subjectId) ?? [];
    if (!list.includes(row.teacherId)) list.push(row.teacherId);
    bySubject.set(row.subjectId, list);
  }
  return bySubject;
}

async function knownTeachers(projectId: string, teacherIds: string[]) {
  if (teacherIds.length === 0) return true;
  const found = await prisma.teacher.count({
    where: { projectId, deletedAt: null, id: { in: teacherIds } },
  });
  return found === teacherIds.length;
}

/** The class, its exam, its section and its subjects must all be this institution's. */
async function scopeProblem(
  projectId: string,
  scope: Scope,
  subjectIds: string[],
): Promise<string | null> {
  if (!scope.classId || !scope.mainExamId) return "Select a class and one of its exams.";
  const exam = await prisma.exam.findFirst({
    where: { id: scope.mainExamId, projectId, classId: scope.classId, deletedAt: null },
    select: { id: true },
  });
  if (!exam) return "Select a class and one of its exams.";
  if (scope.houseId) {
    const house = await prisma.house.findFirst({
      where: { id: scope.houseId, projectId, classId: scope.classId },
      select: { id: true },
    });
    if (!house) return "The section does not belong to the selected class.";
  }
  const unique = [...new Set(subjectIds)];
  const found = await prisma.subject.count({
    where: { projectId, classId: scope.classId, deletedAt: null, id: { in: unique } },
  });
  if (found !== unique.length) return "Select subjects of the selected class.";
  return null;
}

function readScope(formData: FormData): Scope | string {
  const suffix = (optionalText(formData, "suffix") ?? "CT-1").trim();
  if (suffix.length === 0 || suffix.length > 40) {
    return "Give the tests a name of up to 40 letters, such as CT-1.";
  }
  const group = text(formData, "group");
  return {
    classId: text(formData, "classId"),
    mainExamId: text(formData, "mainExamId"),
    houseId: optionalText(formData, "houseId"),
    group: (GROUPS as string[]).includes(group) ? (group as GroupType) : "COMMON",
    suffix,
  };
}

function markProblem(fullMark: number, passMark: number) {
  if (!Number.isFinite(fullMark) || fullMark <= 0) return "Full mark must be greater than zero.";
  if (!Number.isFinite(passMark) || passMark < 0 || passMark > fullMark) {
    return "Pass mark must be between zero and the full mark.";
  }
  return null;
}

/**
 * Creates a class test for each chosen subject of a class — named after the
 * subject and a suffix such as "CT-1" — all linked to one exam and sharing a
 * date, times and room. A subject that already has a test by that name in the
 * same section and group is skipped.
 */
export async function batchCreateClassTests(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "add");
    const ownTeacher = await signedInTeacher(session);

    const scope = readScope(formData);
    if (typeof scope === "string") return { error: scope };
    const subjectIds = [...new Set(formData.getAll("subjectIds").map(String).filter(Boolean))];
    if (subjectIds.length === 0) return { error: "Select at least one subject." };
    const problem = await scopeProblem(session.projectId, scope, subjectIds);
    if (problem) return { error: problem };

    const fullMark = decimal(formData, "fullMark", 20);
    const passMark = decimal(formData, "passMark", 8);
    const markError = markProblem(fullMark, passMark);
    if (markError) return { error: markError };

    // Teachers enter tests under their own name only; other roles choose.
    const autoAssign = !ownTeacher && formData.get("autoAssign") === "on";
    const chosenTeachers = ownTeacher
      ? [ownTeacher]
      : [...new Set(formData.getAll("teacherIds").map(String).filter(Boolean))].slice(0, 50);
    if (!(await knownTeachers(session.projectId, chosenTeachers))) {
      return { error: "Select teachers of this institution." };
    }
    const subjectTeacherIds = autoAssign
      ? await subjectTeachers(session.projectId, subjectIds)
      : new Map<string, string[]>();

    const subjects = await prisma.subject.findMany({
      where: {
        projectId: session.projectId,
        classId: scope.classId,
        deletedAt: null,
        id: { in: subjectIds },
      },
      select: { id: true, name: true },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    });
    const groupValue = scope.group === "COMMON" ? null : scope.group;
    const existing = await prisma.classTestExam.findMany({
      where: {
        projectId: session.projectId,
        classId: scope.classId,
        mainExamId: scope.mainExamId,
        houseId: scope.houseId,
        testName: { in: subjects.map((subject) => testNamed(subject.name, scope.suffix)) },
        deletedAt: null,
      },
      select: { subjectId: true, testName: true, group: true },
    });

    const shared = {
      projectId: session.projectId,
      mainExamId: scope.mainExamId,
      classId: scope.classId,
      houseId: scope.houseId,
      group: groupValue,
      testDate: dateOnly(formData, "testDate"),
      fullMark,
      passMark,
      roomNo: optionalText(formData, "roomNo"),
      startTime: normalizeTime(text(formData, "startTime")),
      endTime: normalizeTime(text(formData, "endTime")),
    };

    const rows = subjects.flatMap((subject) => {
      const testName = testNamed(subject.name, scope.suffix);
      const taken = existing.some(
        (test) =>
          test.subjectId === subject.id &&
          test.testName.toLowerCase() === testName.toLowerCase(),
      );
      if (taken) return [];
      const assigned = subjectTeacherIds.get(subject.id);
      const teachers = assigned && assigned.length > 0 ? assigned : chosenTeachers;
      return [
        {
          ...shared,
          subjectId: subject.id,
          testName,
          teacherId: teachers[0] ?? null,
          teacherIds: (teachers.length > 0 ? teachers : undefined) as
            | Prisma.InputJsonValue
            | undefined,
        },
      ];
    });

    if (rows.length === 0) {
      return {
        error: "Every selected subject already has a test by this name in this section and group.",
      };
    }
    await prisma.classTestExam.createMany({ data: rows });
    await auditTenant(session, "BATCH_CREATE", "ClassTestExam", scope.mainExamId, {
      created: rows.length,
      suffix: scope.suffix,
    });
    revalidate(session.projectSlug, "class-tests", "class-tests/routines", "class-test-reports");
    const skipped = subjects.length - rows.length;
    return {
      success: `Created ${rows.length} class test(s) named “… ${scope.suffix}”${
        skipped > 0 ? `; ${skipped} already existed and were skipped` : ""
      }.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export type ScheduleRow = {
  subjectId: string;
  selected: boolean;
  /** "YYYY-MM-DD", or empty for today. */
  testDate: string;
  startTime: string;
  endTime: string;
  roomNo: string;
  teacherId: string;
  fullMark: string;
  passMark: string;
  /** The test this row already has, when there is one. */
  existingTestId: string;
};

/**
 * Saves a whole class-test routine at once: one row per subject of the
 * class, all under one test name. A ticked row creates its test or updates
 * the one already there; an unticked row is left alone.
 */
export async function saveClassTestSchedule(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "add");
    const ownTeacher = await signedInTeacher(session);

    const scope = readScope(formData);
    if (typeof scope === "string") return { error: scope };
    let rows: ScheduleRow[];
    try {
      rows = JSON.parse(text(formData, "rows"));
    } catch {
      return { error: "Could not read the routine." };
    }
    if (!Array.isArray(rows)) return { error: "Could not read the routine." };
    const chosen = rows.filter((row) => row && row.selected);
    if (chosen.length === 0) return { error: "Tick at least one subject." };
    const problem = await scopeProblem(
      session.projectId,
      scope,
      chosen.map((row) => row.subjectId),
    );
    if (problem) return { error: problem };

    const named = [...new Set(chosen.map((row) => row.teacherId).filter(Boolean))];
    if (!ownTeacher && !(await knownTeachers(session.projectId, named))) {
      return { error: "Select teachers of this institution." };
    }

    const groupValue = scope.group === "COMMON" ? null : scope.group;
    const subjects = await prisma.subject.findMany({
      where: {
        projectId: session.projectId,
        classId: scope.classId,
        deletedAt: null,
        id: { in: chosen.map((row) => row.subjectId) },
      },
      select: { id: true, name: true },
    });
    const nameOf = new Map(subjects.map((subject) => [subject.id, subject.name]));
    // Every test of the routine is its subject followed by the shared name.
    const nameFor = (row: ScheduleRow) =>
      testNamed(nameOf.get(row.subjectId) ?? "", scope.suffix);
    const existing = await prisma.classTestExam.findMany({
      where: {
        projectId: session.projectId,
        classId: scope.classId,
        mainExamId: scope.mainExamId,
        houseId: scope.houseId,
        deletedAt: null,
      },
      select: { id: true, subjectId: true, testName: true, group: true },
    });
    const findExisting = (row: ScheduleRow) =>
      existing.find(
        (test) =>
          (test.group ?? null) === (groupValue ?? null) &&
          (row.existingTestId
            ? test.id === row.existingTestId
            : test.testName.toLowerCase() === nameFor(row).toLowerCase()),
      );

    let saved = 0;
    await prisma.$transaction(async (tx) => {
      for (const row of chosen) {
        const markError = markProblem(Number(row.fullMark), Number(row.passMark));
        if (markError) throw new Error(markError);
        const teacher = ownTeacher || row.teacherId || null;
        const data = {
          testName: nameFor(row),
          testDate: row.testDate ? parseCalendarDate(row.testDate) : null,
          startTime: normalizeTime(row.startTime),
          endTime: normalizeTime(row.endTime),
          roomNo: row.roomNo?.trim() || null,
          fullMark: Number(row.fullMark),
          passMark: Number(row.passMark),
          houseId: scope.houseId,
          teacherId: teacher,
          teacherIds: (teacher ? [teacher] : Prisma.DbNull) as Prisma.InputJsonValue,
        };
        const current = findExisting(row);
        if (current) {
          await tx.classTestExam.update({ where: { id: current.id }, data });
        } else {
          await tx.classTestExam.create({
            data: {
              projectId: session.projectId,
              mainExamId: scope.mainExamId,
              classId: scope.classId,
              subjectId: row.subjectId,
              group: groupValue,
              ...data,
            },
          });
        }
        saved += 1;
      }
    });

    await auditTenant(session, "SCHEDULE", "ClassTestExam", scope.mainExamId, {
      saved,
      suffix: scope.suffix,
    });
    revalidate(session.projectSlug, "class-tests", "class-tests/routines", "class-test-reports");
    return {
      success: `Routine “… ${scope.suffix}” saved for ${saved} subject(s).`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Changes the date, times or room of one class test from the routine list. */
export async function quickUpdateClassTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "edit");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.classTestExam, id, session.projectId))) {
      return { error: "Class test not found." };
    }
    await prisma.classTestExam.update({
      where: { id },
      data: {
        testDate: dateOnly(formData, "testDate"),
        startTime: normalizeTime(text(formData, "startTime")),
        endTime: normalizeTime(text(formData, "endTime")),
        roomNo: optionalText(formData, "roomNo"),
      },
    });
    await auditTenant(session, "UPDATE", "ClassTestExam", id, { routine: true });
    revalidate(session.projectSlug, "class-tests", "class-tests/routines", "class-test-reports");
    return { success: "Routine updated." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
