import { describe, expect, it } from "vitest";
import {
  calculateSubject,
  computeOverallResult,
  gradeBoundGroup,
  gradeForPercentage,
  rankStudents,
  type OverallSubjectOutcome,
  type SubjectConfig,
} from "@/lib/grading";

const config: SubjectConfig = {
  fullMark: 100,
  overallPassMark: 33,
  passingType: "OVERALL",
  components: [
    { key: "CQ", totalMark: 70, passMark: 23, convertTo: 70 },
    { key: "MCQ", totalMark: 30, passMark: 10, convertTo: 30 },
  ],
};

describe("gradeForPercentage", () => {
  it.each([
    [100, "A+", 5],
    [80, "A+", 5],
    [79.99, "A", 4],
    [70, "A", 4],
    [69.99, "A-", 3.5],
    [60, "A-", 3.5],
    [59.99, "B", 3],
    [50, "B", 3],
    [49.99, "C", 2],
    [40, "C", 2],
    [39.99, "D", 1],
    [33, "D", 1],
    [32.99, "F", 0],
  ])("%s%% => %s (%s)", (percentage, grade, gp) => {
    expect(gradeForPercentage(percentage)).toEqual({ grade, gradePoint: gp });
  });
});

describe("calculateSubject", () => {
  it("converts component marks and grades", () => {
    const result = calculateSubject(config, [
      { key: "CQ", marks: 60 },
      { key: "MCQ", marks: 25 },
    ]);
    expect(result.totalMark).toBe(85);
    expect(result.percentage).toBe(85);
    expect(result.grade).toBe("A+");
    expect(result.gradePoint).toBe(5);
    expect(result.passed).toBe(true);
    expect(result.componentTotals).toEqual({ CQ: 60, MCQ: 25 });
  });

  it("handles marks below the pass percentage", () => {
    const result = calculateSubject(config, [
      { key: "CQ", marks: 20 },
      { key: "MCQ", marks: 8 },
    ]);
    expect(result.totalMark).toBe(28);
    expect(result.grade).toBe("F");
    expect(result.passed).toBe(false);
    expect(result.gradePoint).toBe(0);
  });

  it("returns F when absent", () => {
    const result = calculateSubject(config, [], true);
    expect(result.totalMark).toBe(0);
    expect(result.grade).toBe("F");
    expect(result.gradePoint).toBe(0);
  });

  it("fails individual passing when a component is below its pass mark", () => {
    const individual: SubjectConfig = {
      ...config,
      passingType: "INDIVIDUAL",
    };
    const result = calculateSubject(individual, [
      { key: "CQ", marks: 20 }, // below 23
      { key: "MCQ", marks: 30 },
    ]);
    expect(result.totalMark).toBe(50);
    expect(result.grade).toBe("F");
    expect(result.passed).toBe(false);
  });

  it("uses a custom overall pass mark", () => {
    const custom: SubjectConfig = {
      fullMark: 50,
      overallPassMark: 20,
      passingType: "OVERALL",
      components: [{ key: "CQ", totalMark: 50 }],
    };
    const result = calculateSubject(custom, [{ key: "CQ", marks: 20 }]);
    expect(result.percentage).toBe(40);
    expect(result.grade).toBe("C");
  });
});

const outcome = (
  overrides: Partial<OverallSubjectOutcome> &
    Pick<OverallSubjectOutcome, "subjectId" | "type" | "gradePoint">,
): OverallSubjectOutcome => ({
  totalMark: 70,
  fullMark: 100,
  passed: true,
  ...overrides,
});

describe("computeOverallResult", () => {
  it("computes a plain GPA across compulsory subjects", () => {
    const result = computeOverallResult([
      outcome({ subjectId: "a", type: "MAJOR", gradePoint: 5, totalMark: 85 }),
      outcome({ subjectId: "b", type: "MAJOR", gradePoint: 4, totalMark: 75 }),
      outcome({ subjectId: "c", type: "MAJOR", gradePoint: 3.5, totalMark: 65 }),
    ]);
    expect(result.status).toBe("PASS");
    expect(result.gpa).toBe(4.17); // (5+4+3.5)/3 = 4.1666 => 4.17
    expect(result.totalMarks).toBe(225);
    expect(result.compulsoryCount).toBe(3);
  });

  it("excludes the fourth subject from the divisor but adds bonuses", () => {
    const result = computeOverallResult([
      outcome({ subjectId: "a", type: "MAJOR", gradePoint: 5, totalMark: 85 }),
      outcome({ subjectId: "b", type: "MAJOR", gradePoint: 4, totalMark: 75 }),
      outcome({ subjectId: "f", type: "FOURTH", gradePoint: 4.5, totalMark: 78 }),
    ]);
    // compulsory GP sum = 9, fourth bonus GP = 2.5 => 11.5/2 = 5.75 capped 5
    expect(result.gpa).toBe(5);
    // total = 85 + 75 + max(0, 78-40) = 198
    expect(result.totalMarks).toBe(198);
    expect(result.fourthBonusGp).toBe(2.5);
    expect(result.status).toBe("PASS");
  });

  it("failing the fourth subject never fails the student", () => {
    const result = computeOverallResult([
      outcome({ subjectId: "a", type: "MAJOR", gradePoint: 4, totalMark: 70 }),
      outcome({
        subjectId: "f",
        type: "FOURTH",
        gradePoint: 0,
        totalMark: 20,
        passed: false,
      }),
    ]);
    expect(result.status).toBe("PASS");
    expect(result.gpa).toBe(4);
    expect(result.totalMarks).toBe(70);
  });

  it("fails when any compulsory subject is failed", () => {
    const result = computeOverallResult([
      outcome({ subjectId: "a", type: "MAJOR", gradePoint: 5, totalMark: 90 }),
      outcome({
        subjectId: "b",
        type: "MAJOR",
        gradePoint: 0,
        totalMark: 20,
        passed: false,
      }),
    ]);
    expect(result.status).toBe("FAIL");
    expect(result.gpa).toBe(0);
  });

  it("combines bound papers into a single GPA subject", () => {
    const result = computeOverallResult([
      outcome({
        subjectId: "paper1",
        type: "MAJOR",
        gradePoint: 4,
        totalMark: 72,
        boundGroup: "physics",
      }),
      outcome({
        subjectId: "paper2",
        type: "MAJOR",
        gradePoint: 4.5,
        totalMark: 82,
        boundGroup: "physics",
      }),
      outcome({ subjectId: "math", type: "MAJOR", gradePoint: 5, totalMark: 90 }),
    ]);
    // combined physics = 154/200 = 77% => A 4.00; math 5 => GPA 4.5
    expect(result.compulsoryCount).toBe(2);
    expect(result.status).toBe("PASS");
    expect(result.gpa).toBe(4.5);
    expect(result.totalMarks).toBe(244);
  });

  it("excludes additional subjects entirely", () => {
    const result = computeOverallResult([
      outcome({ subjectId: "a", type: "MAJOR", gradePoint: 4, totalMark: 70 }),
      outcome({
        subjectId: "extra",
        type: "ADDITIONAL",
        gradePoint: 5,
        totalMark: 95,
      }),
    ]);
    expect(result.totalMarks).toBe(70);
    expect(result.gpa).toBe(4);
    expect(result.compulsoryCount).toBe(1);
  });
});

describe("gradeBoundGroup", () => {
  const paper = (overrides: Partial<OverallSubjectOutcome>) => ({
    subjectId: "paper",
    type: "MAJOR" as const,
    totalMark: 0,
    fullMark: 100,
    gradePoint: 0,
    passed: false,
    overallPassMark: 33,
    passingType: "INDIVIDUAL" as const,
    components: [],
    ...overrides,
  });
  const parts = (cq: number | null, mcq: number | null) => [
    { key: "CQ", raw: cq, converted: cq ?? 0, passMark: 23 },
    { key: "MCQ", raw: mcq, converted: mcq ?? 0, passMark: 10 },
  ];

  it("lets a strong paper carry a weak one, component by component", () => {
    // Paper 1 alone fails the CQ pass mark (10 < 23); together the papers
    // clear every combined pass mark.
    const result = gradeBoundGroup([
      paper({ components: parts(10, 20), totalMark: 30 }),
      paper({ components: parts(60, 25), totalMark: 85 }),
    ]);
    // 115 of 200 is 57.5%, a B: passed, though paper 1 alone would fail.
    expect(result.totalMark).toBe(115);
    expect(result.grade).toBe("B");
    expect(result.gradePoint).toBe(3);
    expect(result.passed).toBe(true);
  });

  it("fails when a component is below its combined pass mark", () => {
    // CQ 10 + 20 = 30 against a combined pass mark of 46.
    const result = gradeBoundGroup([
      paper({ components: parts(10, 30), totalMark: 40 }),
      paper({ components: parts(20, 30), totalMark: 50 }),
    ]);
    expect(result.grade).toBe("F");
    expect(result.passed).toBe(false);
  });

  it("fails when either paper was absent", () => {
    const result = gradeBoundGroup([
      paper({ components: parts(70, 30), totalMark: 100, absent: true }),
      paper({ components: parts(70, 30), totalMark: 100 }),
    ]);
    expect(result.passed).toBe(false);
  });

  it("grades against the combined overall pass marks", () => {
    // 36 + 36 of 200: the pair passes at 36%.
    const base = { passingType: "OVERALL" as const, overallPassMark: 36 };
    expect(
      gradeBoundGroup([paper({ ...base, totalMark: 30 }), paper({ ...base, totalMark: 39 })])
        .grade,
    ).toBe("F");
    expect(
      gradeBoundGroup([paper({ ...base, totalMark: 31 }), paper({ ...base, totalMark: 41 })])
        .gradePoint,
    ).toBe(1);
  });
});

describe("rankStudents", () => {
  it("orders pass first, then GPA, total and roll", () => {
    const ranked = rankStudents([
      { studentId: "c", roll: 3, status: "PASS", gpa: 4, totalMarks: 400 },
      { studentId: "a", roll: 1, status: "PASS", gpa: 5, totalMarks: 450 },
      { studentId: "b", roll: 2, status: "FAIL", gpa: 0, totalMarks: 200 },
      { studentId: "d", roll: 4, status: "PASS", gpa: 4, totalMarks: 420 },
    ]);
    expect(ranked.map((row) => row.studentId)).toEqual(["a", "d", "c", "b"]);
    expect(ranked.map((row) => row.position)).toEqual([1, 2, 3, 4]);
  });
});
