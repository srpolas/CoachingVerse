import type { GroupType } from "@prisma/client";

export type CarryTest = {
  id: string;
  /** Null or COMMON when every group sits the test. */
  group: GroupType | null;
  /** Null when every section sits the test. */
  houseId: string | null;
  fullMark: number;
};

export type CarryStudent = { id: string; houseId: string; group: GroupType };

export type CarryMark = {
  classTestExamId: string;
  studentId: string;
  marks: number | null;
  isAbsent: boolean;
};

/**
 * Rounds half away from zero. The value is read through a short decimal
 * form first, so a number stored as 14.499999999999998 still rounds as 14.5.
 */
export function roundAwayFromZero(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  return (Math.sign(value) * Math.round(scaled)) / factor;
}

/**
 * The linked tests that count for a student: those for their group (or for
 * every group) and their section (or for every section).
 */
export function testsForStudent<T extends CarryTest>(
  tests: T[],
  student: CarryStudent,
): T[] {
  return tests.filter(
    (test) =>
      (!test.group || test.group === "COMMON" || test.group === student.group) &&
      (!test.houseId || test.houseId === student.houseId),
  );
}

/**
 * What a student's class tests leave in one marked component. Each test is
 * scaled to the component's full mark (`slotMax`, or 10 when that is not set);
 * an absent student or a missing mark scores zero for that test. The mean of
 * the scaled marks is then taken as `percent` of itself and rounded to two
 * decimals, half away from zero.
 *
 * Null when no linked test counts for the student, so their mark is left alone.
 */
export function carriedMark(
  tests: CarryTest[],
  marks: CarryMark[],
  student: CarryStudent,
  slotMax: number,
  percent: number,
): number | null {
  const applicable = testsForStudent(tests, student);
  if (applicable.length === 0) return null;
  const max = slotMax > 0 ? slotMax : 10;
  const byTest = new Map(
    marks
      .filter((mark) => mark.studentId === student.id)
      .map((mark) => [mark.classTestExamId, mark]),
  );

  let total = 0;
  for (const test of applicable) {
    const mark = byTest.get(test.id);
    const obtained =
      mark && !mark.isAbsent && mark.marks != null ? mark.marks : 0;
    // A test without a full mark cannot be scaled and adds nothing.
    total += test.fullMark > 0 ? (obtained / test.fullMark) * max : 0;
  }
  const average = total / applicable.length;
  return roundAwayFromZero((average * percent) / 100);
}
