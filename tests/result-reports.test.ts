import { describe, expect, it } from "vitest";
import {
  boundPairs,
  cellText,
  failReport,
  ordinal,
  standingRows,
  subjectGrades,
  tabulationSheet,
  topStudents,
} from "@/lib/result-reports";
import type { ExamResults, StudentResultRow, StudentSubjectCell } from "@/lib/results";
import type { OverallResult } from "@/lib/grading";

type RowInput = Partial<StudentResultRow> & {
  id: string;
  roll: number;
  houseId?: string;
  group?: StudentResultRow["group"];
};

function cell(overrides: Partial<StudentSubjectCell> & { subjectId: string }): StudentSubjectCell {
  return {
    totalMark: 0,
    fullMark: 100,
    overallPassMark: 33,
    grade: "F",
    gradePoint: 0,
    passed: false,
    type: "MAJOR",
    entered: true,
    absent: false,
    components: [],
    terms: [],
    highest: 100,
    ...overrides,
  };
}

function row(input: RowInput): StudentResultRow {
  const failedSubjects = input.failedSubjects ?? [];
  const gpa = input.gpa ?? 0;
  const status = input.status ?? "FAIL";
  const overall: OverallResult = {
    gpa,
    totalMarks: input.totalMarks ?? 0,
    status,
    compulsoryCount: 1,
    fourthBonusMarks: 0,
    fourthBonusGp: 0,
    combined: input.overall?.combined ?? [],
  };
  return {
    code: `S${input.roll}`,
    name: `Student ${input.roll}`,
    classId: "class",
    houseId: input.houseId ?? "A",
    houseName: input.houseId === "B" ? "B" : "A",
    group: input.group ?? "SCIENCE",
    session: null,
    gender: null,
    religion: null,
    photoUrl: null,
    guardianMobile: null,
    cells: [],
    overall,
    status,
    gpa,
    totalMarks: input.totalMarks ?? 0,
    incomplete: false,
    attended: true,
    letterGrade: status === "PASS" ? "A" : "F",
    failedSubjects,
    failedCount: failedSubjects.length,
    totalExamMarks: 300,
    obtainedPct: 50,
    position: input.position ?? 1,
    positionInSection: 1,
    positionInGroup: 1,
    ...input,
    id: input.id,
    roll: input.roll,
  } as StudentResultRow;
}

function results(rows: StudentResultRow[], subjects?: ExamResults["subjects"]): ExamResults {
  return {
    exam: {
      id: "e",
      name: "Exam",
      sheetName: "Exam",
      code: "EX",
      className: "Ten",
      category: "MAIN",
      mainResultPublished: false,
      isCombined: false,
    },
    subjects: subjects ?? [{ subjectId: "math", name: "Math", code: "1", fullMark: 100, boundSubjectId: null }],
    terms: [],
    rows,
    attendedCount: rows.filter((item) => item.attended).length,
  };
}

describe("cellText", () => {
  it("marks unentered and absent cells", () => {
    expect(cellText(undefined, true)).toBe("-");
    expect(cellText(cell({ subjectId: "m", entered: false }), true)).toBe("-");
    expect(cellText(cell({ subjectId: "m", absent: true }), false)).toBe("Absent");
  });

  it("lists component marks with their conversion before the total", () => {
    const text = cellText(
      cell({
        subjectId: "m",
        totalMark: 52.5,
        grade: "C",
        components: [
          { key: "CQ", label: "CQ", totalMark: 70, passMark: 23, convertTo: 70, raw: 40, converted: 40 },
          { key: "MCQ", label: "MCQ", totalMark: 25, passMark: 10, convertTo: 30, raw: 12.5, converted: 15 },
        ],
      }),
      true,
    );
    expect(text).toBe("CQ 40\nMCQ 12.5 = 15\n52.5\nC");
  });

  it("tags fourth and additional subjects", () => {
    expect(cellText(cell({ subjectId: "m", type: "FOURTH", totalMark: 55, grade: "B" }), false)).toBe("55 *\nB");
    expect(cellText(cell({ subjectId: "m", type: "ADDITIONAL", totalMark: 80, grade: "A+" }), false)).toBe("80 ^\nA+");
  });
});

describe("tabulation sheet", () => {
  const subjects: ExamResults["subjects"] = [
    { subjectId: "p1", name: "Physics 1st", code: null, fullMark: 100, boundSubjectId: "p2" },
    { subjectId: "math", name: "Math", code: null, fullMark: 100, boundSubjectId: null },
    { subjectId: "p2", name: "Physics 2nd", code: null, fullMark: 100, boundSubjectId: "p1" },
  ];
  const combined = {
    subjectId: "p1:p2",
    type: "MAJOR" as const,
    totalMark: 150,
    fullMark: 200,
    gradePoint: 3,
    grade: "B",
    passed: true,
    boundGroup: "p1:p2",
  };
  const data = results(
    [
      row({
        id: "a",
        roll: 2,
        position: 1,
        status: "PASS",
        gpa: 4.5,
        totalMarks: 400,
        cells: [cell({ subjectId: "p1", totalMark: 70, grade: "C", passed: true }), cell({ subjectId: "p2", totalMark: 80, grade: "B", passed: true })],
        overall: { ...row({ id: "x", roll: 1 }).overall, combined: [combined] },
      }),
      row({ id: "b", roll: 1, position: 0, incomplete: true }),
    ],
    subjects,
  );

  it("puts the combined column after the second paper and keeps both header rows", () => {
    const sheet = tabulationSheet(data, false);
    const first = sheet.headers[0].map((item) => item.text);
    expect(first).toEqual([
      "Student ID",
      "Student Name",
      "Physics 1st",
      "Math",
      "Physics 2nd",
      "Combined: Physics 1st & Physics 2nd",
      "Total Mark",
      "GPA",
      "Position",
    ]);
    expect(sheet.headers[1].map((item) => item.text)).toEqual([
      "Full 100",
      "Full 100",
      "Full 100",
      "Both papers",
    ]);
    expect(sheet.columnCount).toBe(9);
  });

  it("writes the combined total and leaves incomplete results unranked", () => {
    const [ranked, pending] = tabulationSheet(data, false).rows;
    expect(ranked[5]).toBe("150\nB (GP 3.00)");
    expect(ranked[8]).toBe("1st");
    expect(pending[2]).toBe("-");
    expect(pending[8]).toBe("-");
  });

  it("finds bound pairs once, in subject order", () => {
    expect(boundPairs(data)).toEqual([
      expect.objectContaining({ key: "p1:p2", firstId: "p1", secondId: "p2", label: "Physics 1st & Physics 2nd" }),
    ]);
  });
});

describe("standings", () => {
  const data = results([
    row({ id: "a", roll: 1, position: 3, status: "PASS", gpa: 4 }),
    row({ id: "b", roll: 2, position: 1, status: "PASS", gpa: 5 }),
    row({ id: "c", roll: 3, position: 0, incomplete: true, attended: false }),
  ]);

  it("orders by merit, with results still waiting for marks last", () => {
    expect(standingRows(data, "position").map((item) => item.id)).toEqual(["b", "a", "c"]);
    expect(standingRows(data, "roll").map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("top students", () => {
  const data = results([
    row({ id: "a", roll: 1, group: "SCIENCE", position: 2, status: "PASS", gpa: 4 }),
    row({ id: "b", roll: 2, group: "SCIENCE", position: 1, status: "PASS", gpa: 5 }),
    row({ id: "c", roll: 3, group: "SCIENCE", position: 3, status: "FAIL", gpa: 0 }),
    row({ id: "d", roll: 4, group: "HUMANITIES", position: 1, status: "PASS", gpa: 4.5 }),
    row({ id: "e", roll: 5, group: "COMMON", position: 1, status: "PASS", gpa: 4.8 }),
  ]);

  it("takes the best few per group and counts the whole class", () => {
    const { groups, summaries } = topStudents(data, "group", 2);
    // "Common" does not stand alone when the class has groups.
    expect(groups.map((group) => group.key)).toEqual(["HUMANITIES", "SCIENCE"]);
    expect(groups.find((group) => group.key === "SCIENCE")?.rows.map((item) => item.id)).toEqual(["b", "a"]);
    const total = summaries.find((summary) => summary.key === "total");
    expect(total).toMatchObject({ total: 5, attended: 5, passed: 4, failed: 1 });
    expect(total?.gradeCounts["A"]).toBe(4);
    expect(total?.gradeCounts["F"]).toBe(1);
    expect(total?.passPct).toBe(80);
  });

  it("ranks by section when asked", () => {
    const bySection = topStudents(
      results([
        row({ id: "a", roll: 1, houseId: "A", position: 1 }),
        row({ id: "b", roll: 2, houseId: "B", position: 1 }),
      ]),
      "section",
      3,
    );
    expect(bySection.groups.map((group) => group.label)).toEqual(["A", "B"]);
  });
});

describe("subject grades", () => {
  const data = results(
    [
      row({ id: "a", roll: 2, cells: [cell({ subjectId: "math", grade: "A" })] }),
      row({ id: "b", roll: 1, cells: [cell({ subjectId: "math", grade: "F" })] }),
      row({ id: "c", roll: 3, cells: [cell({ subjectId: "math", absent: true })] }),
    ],
    [
      { subjectId: "math", name: "Math", code: null, fullMark: 100, boundSubjectId: null },
      { subjectId: "art", name: "Art", code: null, fullMark: 50, boundSubjectId: null },
    ],
  );

  it("lists the rolls behind one grade and skips subjects without it", () => {
    const failed = subjectGrades(data, "F");
    expect(failed).toHaveLength(1);
    expect(failed[0].students.map((student) => student.roll)).toEqual([1, 3]);
    expect(subjectGrades(data, "A+")).toEqual([]);
  });

  it("reports every subject and calls a mixed list mixed", () => {
    const all = subjectGrades(data, "all");
    expect(all.map((item) => item.name)).toEqual(["Math"]);
    expect(all[0].grade).toBe("Mixed");
  });
});

describe("fail report", () => {
  const data = results([
    row({ id: "a", roll: 1, failedSubjects: ["Math"] }),
    row({ id: "b", roll: 2, failedSubjects: ["Math", "Physics 1st & Physics 2nd"] }),
    row({ id: "c", roll: 3, status: "PASS", failedSubjects: [] }),
    row({ id: "d", roll: 4, incomplete: true, attended: false }),
  ]);

  it("groups failures by how many subjects were failed", () => {
    const { byCount, overview } = failReport(data, "byCount");
    expect(byCount.map((group) => [group.subjectCount, group.rows.map((item) => item.roll)])).toEqual([
      [1, [1]],
      [2, [2]],
    ]);
    expect(overview).toMatchObject({ total: 4, attended: 3, passed: 1, failed: 2 });
  });

  it("lists students under each failed subject, including two-paper subjects", () => {
    const { bySubject } = failReport(
      results(data.rows, [
        { subjectId: "math", name: "Math", code: null, fullMark: 100, boundSubjectId: null },
        { subjectId: "p1", name: "Physics 1st", code: null, fullMark: 100, boundSubjectId: "p2" },
        { subjectId: "p2", name: "Physics 2nd", code: null, fullMark: 100, boundSubjectId: "p1" },
      ]),
      "bySubject",
    );
    expect(bySubject.map((subject) => [subject.name, subject.rows.map((item) => item.roll)])).toEqual([
      ["Math", [1, 2]],
      ["Physics 1st", [2]],
      ["Physics 2nd", [2]],
    ]);
  });
});

describe("ordinal", () => {
  it("uses the English endings, including 11th, 12th and 13th", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
    ]);
  });
});
