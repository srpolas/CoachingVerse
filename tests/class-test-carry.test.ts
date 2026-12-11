import { describe, expect, it } from "vitest";
import {
  carriedMark,
  roundAwayFromZero,
  testsForStudent,
  type CarryMark,
  type CarryStudent,
  type CarryTest,
} from "@/lib/class-test-carry";

const test = (id: string, overrides: Partial<CarryTest> = {}): CarryTest => ({
  id,
  group: null,
  houseId: null,
  fullMark: 20,
  ...overrides,
});

const science: CarryStudent = { id: "s1", houseId: "A", group: "SCIENCE" };
const humanities: CarryStudent = { id: "s2", houseId: "B", group: "HUMANITIES" };

const mark = (classTestExamId: string, marks: number | null, isAbsent = false): CarryMark => ({
  classTestExamId,
  studentId: "s1",
  marks,
  isAbsent,
});

describe("which class tests count for a student", () => {
  const tests = [
    test("all"),
    test("science", { group: "SCIENCE" }),
    test("humanities", { group: "HUMANITIES" }),
    test("common", { group: "COMMON" }),
    test("section-a", { houseId: "A" }),
    test("science-b", { group: "SCIENCE", houseId: "B" }),
  ];

  it("takes the tests for every student and for the student's own group", () => {
    expect(testsForStudent(tests, science).map((row) => row.id)).toEqual([
      "all",
      "science",
      "common",
      "section-a",
    ]);
    expect(testsForStudent(tests, humanities).map((row) => row.id)).toEqual([
      "all",
      "humanities",
      "common",
    ]);
  });

  it("is empty when only other groups or sections have tests", () => {
    expect(testsForStudent([test("science", { group: "SCIENCE" })], humanities)).toEqual([]);
    expect(testsForStudent([test("b", { houseId: "B" })], science)).toEqual([]);
  });
});

describe("carried mark", () => {
  it("scales each test to the component and averages", () => {
    const tests = [test("t1"), test("t2"), test("t3")];
    const marks = [mark("t1", 15), mark("t2", 10), mark("t3", 20)];
    // 15/20, 10/20 and 20/20 of 10 is 7.5, 5 and 10; the mean is 7.5.
    expect(carriedMark(tests, marks, science, 10, 100)).toBe(7.5);
    // A component worth 25 keeps the same share.
    expect(carriedMark(tests, marks, science, 25, 100)).toBe(18.75);
  });

  it("counts an absence or a missing mark as zero", () => {
    const tests = [test("t1"), test("t2"), test("t3"), test("t4")];
    const marks = [mark("t1", 20), mark("t2", 18, true), mark("t3", null)];
    // Only t1 scores; the mean over four tests is a quarter of the component.
    expect(carriedMark(tests, marks, science, 20, 100)).toBe(5);
  });

  it("takes the percentage of the average", () => {
    const tests = [test("t1")];
    expect(carriedMark(tests, [mark("t1", 16)], science, 10, 25)).toBe(2);
    expect(carriedMark(tests, [mark("t1", 16)], science, 10, 33)).toBe(2.64);
  });

  it("falls back to a component worth 10", () => {
    expect(carriedMark([test("t1")], [mark("t1", 10)], science, 0, 100)).toBe(5);
  });

  it("leaves the student alone when no linked test counts for them", () => {
    const tests = [test("science", { group: "SCIENCE" })];
    expect(carriedMark(tests, [mark("science", 20)], humanities, 10, 100)).toBeNull();
    expect(carriedMark([], [], science, 10, 100)).toBeNull();
  });

  it("only reads the student's own marks", () => {
    const tests = [test("t1")];
    const other: CarryMark = { ...mark("t1", 20), studentId: "someone-else" };
    expect(carriedMark(tests, [other], science, 10, 100)).toBe(0);
  });

  it("adds nothing from a test that has no full mark", () => {
    const tests = [test("t1"), test("broken", { fullMark: 0 })];
    // t1 fills the component; the broken test still counts as a zero.
    expect(carriedMark(tests, [mark("t1", 20), mark("broken", 15)], science, 10, 100)).toBe(5);
  });
});

describe("rounding", () => {
  it("rounds half away from zero at two decimals", () => {
    expect(roundAwayFromZero(1.005)).toBe(1.01);
    expect(roundAwayFromZero(0.145)).toBe(0.15);
    expect(roundAwayFromZero(2.344)).toBe(2.34);
    expect(roundAwayFromZero(-2.345)).toBe(-2.35);
    expect(roundAwayFromZero(-2.344)).toBe(-2.34);
    expect(roundAwayFromZero(7.5)).toBe(7.5);
    expect(roundAwayFromZero(0)).toBe(0);
  });
});
