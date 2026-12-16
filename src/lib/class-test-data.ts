import "server-only";
import type { GroupType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { currentClassScope, isClassAllowed } from "@/lib/class-scope";
import type { SheetStudent } from "@/lib/exam-sheets";
import {
  testSuffix,
  classTestStandings,
  reportedSubjects,
  type ReportMark,
  type ReportSubject,
  type ReportTest,
  type ClassTestStanding,
} from "@/lib/class-test-reports";

export type ClassTestFilter = {
  classId: string;
  mainExamId: string;
  /** Narrows to the section's own tests and those for every section. */
  houseId?: string | null;
  /** The part of the test names after the subject, e.g. "CT-1". */
  suffix?: string | null;
};

export type ClassTestData = {
  exam: { id: string; name: string; sheetName: string };
  className: string;
  /** In date order; tests without a date come first. */
  tests: ReportTest[];
  marks: ReportMark[];
  /** Active students of the class in roll order. */
  students: SheetStudent[];
  /** Subjects of the class in exam order. */
  subjects: ReportSubject[];
  /** Precomputed standings for report pages. */
  standings: import("@/lib/class-test-reports").ClassTestStanding[];
};

/**
 * The class tests of one class linked to one exam, with their marks, the
 * class roster and its subjects — what the routine, sheets, tokens and
 * reports of class tests are built from. Null when the exam is not this
 * class's.
 */
export async function loadClassTests(
  projectId: string,
  filter: ClassTestFilter,
): Promise<ClassTestData | null> {
  const scope = await currentClassScope(projectId);
  if (!isClassAllowed(scope, filter.classId)) return null;

  const exam = await prisma.exam.findFirst({
    where: {
      id: filter.mainExamId,
      projectId,
      classId: filter.classId,
      deletedAt: null,
    },
    select: { id: true, name: true, resultSheetName: true, class: { select: { name: true } } },
  });
  if (!exam) return null;

  const tests = await prisma.classTestExam.findMany({
    where: {
      projectId,
      classId: filter.classId,
      mainExamId: filter.mainExamId,
      deletedAt: null,
      ...(filter.houseId
        ? { OR: [{ houseId: null }, { houseId: filter.houseId }] }
        : {}),
    },
    include: {
      subject: { select: { name: true, code: true, numericalOrder: true } },
    },
    orderBy: [{ testDate: "asc" }, { startTime: "asc" }],
  });
  // Tests of one routine share the part of their name after the subject.
  const listed = filter.suffix
    ? tests.filter((test) => testSuffix(test.testName, test.subject.name) === filter.suffix)
    : tests;
  const marks = await prisma.classTestMark.findMany({
    where: {
      projectId,
      classTestExamId: { in: listed.map((test) => test.id) },
    },
    select: {
      classTestExamId: true,
      studentId: true,
      marks: true,
      isAbsent: true,
    },
  });
  const [students, subjects] = await Promise.all([
    prisma.student.findMany({
      where: { projectId, classId: filter.classId, status: "ACTIVE", deletedAt: null },
      include: {
        house: { select: { name: true } },
        subjects: { select: { subjectId: true, type: true } },
      },
      orderBy: { roll: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId, classId: filter.classId, deletedAt: null, status: true },
      select: { id: true, name: true, code: true, numericalOrder: true },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
  ]);

  const subjectOrder = new Map(
    subjects.map((subject, index) => [subject.id, index] as const),
  );
  const sorted = [...listed].sort(
    (a, b) =>
      (a.testDate?.getTime() ?? 0) - (b.testDate?.getTime() ?? 0) ||
      (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
      subjectOrder.get(a.subjectId)! - subjectOrder.get(b.subjectId)!,
  );

  // Precompute standings for the report pages.
  const { classTestStandings } = await import("@/lib/class-test-reports");
  const mappedTests = sorted.map((test) => ({
    ...test,
    teacherIds: [
      ...(test.teacherId ? [test.teacherId] : []),
      ...(Array.isArray(test.teacherIds)
        ? (test.teacherIds as unknown[]).map(String)
        : []),
      ].filter((id, index, all) => all.indexOf(id) === index),
      status: test.status,
      fullMark: Number(test.fullMark),
      subjectName: test.subject.name,
      subjectCode: test.subject.code,
    }));
  const standings = classTestStandings(
    mappedTests,
    marks.map((mark) => ({
      classTestExamId: mark.classTestExamId,
      studentId: mark.studentId,
      marks: mark.marks == null ? null : Number(mark.marks),
      isAbsent: mark.isAbsent,
    })),
    students.map((student) => ({
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      houseId: student.houseId,
      houseName: student.house.name,
      group: student.group as GroupType,
      gender: student.gender,
      religion: student.religion,
      photoUrl: student.photoUrl,
      subjects: student.subjects.map((row) => ({
        subjectId: row.subjectId,
        type: row.type,
      })),
    })),
    subjects.map((subject, index) => ({
      subjectId: subject.id,
      name: subject.name,
      code: subject.code,
      order: index,
    })),
  );

  return {
    exam: { id: exam.id, name: exam.name, sheetName: exam.resultSheetName || exam.name },
    className: exam.class.name,
    tests: sorted.map((test) => ({
      id: test.id,
      group: test.group,
      houseId: test.houseId,
      fullMark: Number(test.fullMark),
      subjectId: test.subjectId,
      subjectName: test.subject.name,
      subjectCode: test.subject.code,
      testName: test.testName,
      testDate: test.testDate,
      startTime: test.startTime,
      endTime: test.endTime,
      roomNo: test.roomNo,
      teacherIds: [
        ...(test.teacherId ? [test.teacherId] : []),
        ...(Array.isArray(test.teacherIds)
          ? (test.teacherIds as unknown[]).map(String)
          : []),
      ].filter((id, index, all) => all.indexOf(id) === index),
      status: test.status,
    })),
    marks: marks.map((mark) => ({
      classTestExamId: mark.classTestExamId,
      studentId: mark.studentId,
      marks: mark.marks == null ? null : Number(mark.marks),
      isAbsent: mark.isAbsent,
    })),
    students: students.map((student) => ({
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      houseId: student.houseId,
      houseName: student.house.name,
      group: student.group as GroupType,
      gender: student.gender,
      religion: student.religion,
      photoUrl: student.photoUrl,
      subjects: student.subjects.map((row) => ({
        subjectId: row.subjectId,
        type: row.type,
      })),
    })),
    subjects: subjects.map((subject, index) => ({
      subjectId: subject.id,
      name: subject.name,
      code: subject.code,
      order: index,
    })),
    standings,
  };
}

/** The names of the class tests of a class linked to an exam, for the name filter. */
export async function classTestNames(
  projectId: string,
  classId: string,
  mainExamId?: string | null,
): Promise<string[]> {
  const rows = await prisma.classTestExam.findMany({
    where: {
      projectId,
      classId,
      deletedAt: null,
      ...(mainExamId ? { mainExamId } : {}),
    },
    distinct: ["testName"],
    select: { testName: true },
    orderBy: { testName: "asc" },
  });
  return rows.map((row) => row.testName);
}

/** The routine names — the part after the subject — of a class's class tests,
 * for the routine filter. An exam narrows it to the tests linked to it.
 */
export async function classTestSuffixes(
  projectId: string,
  classId: string,
  mainExamId?: string | null,
): Promise<string[]> {
  const rows = await prisma.classTestExam.findMany({
    where: {
      projectId,
      classId,
      deletedAt: null,
      ...(mainExamId ? { mainExamId } : {}),
    },
    select: { testName: true, subject: { select: { name: true } } },
  });
  return [...new Set(rows.map((row) => testSuffix(row.testName, row.subject.name)))].sort();
}
