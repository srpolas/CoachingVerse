import {
  roundAwayFromZero,
  testsForStudent,
  type CarryMark,
  type CarryStudent,
  type CarryTest,
} from "@/lib/class-test-carry";
import type { GroupType } from "@prisma/client";

/** A class test as the reports and routine sheets read it. */
export type ReportTest = CarryTest & {
  subjectId: string;
  subjectName: string;
  subjectCode: string | null;
  testName: string;
  testDate: Date | null;
  startTime: string | null;
  endTime: string | null;
  roomNo: string | null;
  /** Ids of the teachers named for the test; the first is the lead teacher. */
  teacherIds: string[];
  /** A disabled test takes no marks and is left out of reports. */
  status: boolean;
  group: GroupType | null;
  houseId: string | null;
  fullMark: number;
};

export type ReportMark = CarryMark;

export type ReportSubject = {
  subjectId: string;
  name: string;
  code: string | null;
  order: number;
};

export type ReportStudent = CarryStudent & {
  name: string;
  roll: number;
  /** The student code shown on the marksheet. */
  code?: string;
  /** Name of the student's section, for the result list. */
  houseName?: string;
};

export type TestMark = {
  testId: string;
  testName: string;
  fullMark: number;
  /** The mark as recorded; null when the student has no mark for the test. */
  mark: number | null;
  absent: boolean;
};

export type SubjectAverage = {
  subjectId: string;
  name: string;
  code: string | null;
  /** Mean mark over the tests that count; an absence or a missing mark is zero. */
  average: number;
  /** Mean full mark of those tests. */
  fullMark: number;
  testCount: number;
  tests: TestMark[];
};

export type ClassTestStanding = {
  student: ReportStudent;
  subjects: SubjectAverage[];
  /** Sum of the subject averages. */
  total: number;
  /** Rank in the class and in the student's own section, by total then roll. */
  classPosition: number;
  sectionPosition: number;
  /** Sat at least one of the tests that count. */
  attended: boolean;
};

/** What a recorded test mark counts with: zero for an absence. */
export function countedMark(test: Pick<TestMark, "mark" | "absent">): number {
  if (test.absent) return 0;
  return test.mark ?? 0;
}

/**
 * A student's marks per subject. For each subject the tests that count for
 * the student are averaged: an absent student or a missing mark scores zero,
 * and the mean is rounded to two decimals, half away from zero. Subjects
 * without a test for this student are left out.
 */
export function subjectAverages(
  tests: ReportTest[],
  marks: ReportMark[],
  student: CarryStudent,
  subjects: ReportSubject[],
  onlySubjectId?: string | null,
): SubjectAverage[] {
  const own = marks.filter((mark) => mark.studentId === student.id);
  const result: SubjectAverage[] = [];

  for (const subject of subjects) {
    if (onlySubjectId && subject.subjectId !== onlySubjectId) continue;
    const applicable = testsForStudent(tests, student).filter(
      (test) => test.subjectId === subject.subjectId,
    );
    if (applicable.length === 0) continue;

    const rows: TestMark[] = applicable.map((test) => {
      const mark = own.find((row) => row.classTestExamId === test.id);
      return {
        testId: test.id,
        testName: test.testName,
        fullMark: test.fullMark,
        mark: mark && !mark.isAbsent ? mark.marks : null,
        absent: mark?.isAbsent ?? false,
      };
    });
    const obtained = rows.reduce((sum, row) => sum + countedMark(row), 0);
    const fullMarks = rows.reduce((sum, row) => sum + row.fullMark, 0);
    result.push({
      subjectId: subject.subjectId,
      name: subject.name,
      code: subject.code,
      average: roundAwayFromZero(obtained / rows.length),
      fullMark: roundAwayFromZero(fullMarks / rows.length),
      testCount: rows.length,
      tests: rows,
    });
  }
  return result;
}

/**
 * Every student's subject averages, total and positions. Positions are taken
 * over exactly the students given, so pass the whole class for a ranking
 * that holds whichever section is being looked at.
 */
export function classTestStandings(
  tests: ReportTest[],
  marks: ReportMark[],
  students: ReportStudent[],
  subjects: ReportSubject[],
): ClassTestStanding[] {
  const rows: ClassTestStanding[] = students.map((student) => {
    const applicable = new Set(testsForStudent(tests, student).map((test) => test.id));
    const subjectRows = subjectAverages(tests, marks, student, subjects);
    return {
      student,
      subjects: subjectRows,
      total: roundAwayFromZero(subjectRows.reduce((sum, row) => sum + row.average, 0)),
      classPosition: 0,
      sectionPosition: 0,
      attended: marks.some(
        (mark) =>
          mark.studentId === student.id && !mark.isAbsent && applicable.has(mark.classTestExamId),
      ),
    };
  });

  const byMerit = (list: ClassTestStanding[]) =>
    [...list].sort((a, b) => b.total - a.total || a.student.roll - b.student.roll);

  byMerit(rows).forEach((row, index) => {
    row.classPosition = index + 1;
  });

  const sections = new Map<string, ClassTestStanding[]>();
  for (const row of rows) {
    const list = sections.get(row.student.houseId) ?? [];
    list.push(row);
    sections.set(row.student.houseId, list);
  }
  for (const list of sections.values()) {
    byMerit(list).forEach((row, index) => {
      row.sectionPosition = index + 1;
    });
  }
  return rows;
}

/** Subjects in the order met that at least one of the students has a test for. */
export function reportedSubjects(standings: ClassTestStanding[]): ReportSubject[] {
  const seen = new Map<string, ReportSubject>();
  for (const row of standings) {
    for (const subject of row.subjects) {
      if (!seen.has(subject.subjectId)) {
        seen.set(subject.subjectId, {
          subjectId: subject.subjectId,
          name: subject.name,
          code: subject.code,
          order: seen.size,
        });
      }
    }
  }
  return [...seen.values()];
}

/** "12.50"; an unrounded zero still prints in full. */
export function formatAverage(value: number): string {
  return value.toFixed(2);
}

/**
 * The part of a class test's name that follows its subject: "CT-1" for
 * "Bangla CT-1". A name that is not its subject plus something is the whole
 * name, so tests named by hand still group under what they are called.
 */
export function testSuffix(testName: string, subjectName: string): string {
  return testName.toLowerCase().startsWith(subjectName.toLowerCase() + " ")
    ? testName.slice(subjectName.length).trim()
    : testName.trim();
}

/** What goes in a tabulation cell: the mark, "A" for absent or "-" for not entered. */
export function testCell(test: TestMark | undefined): string {
  if (!test) return "-";
  if (test.absent) return "A";
  return test.mark == null ? "-" : String(test.mark);
}
