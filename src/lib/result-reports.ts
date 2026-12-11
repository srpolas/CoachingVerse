/**
 * Pure builders that turn a loaded exam result into report data and export
 * sheets. Pages render from the same structures, so a printed or exported
 * file always matches what is on screen.
 */
import type { ExamResults, StudentResultRow, StudentSubjectCell } from "@/lib/results";
import type { ExportCell, ExportHeaderCell, ExportSheet } from "@/lib/table-export";

export const GRADE_ORDER = ["A+", "A", "A-", "B", "C", "D", "F"] as const;
export type Grade = (typeof GRADE_ORDER)[number];

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const GROUP_LABEL: Record<string, string> = {
  COMMON: "Common",
  SCIENCE: "Science",
  HUMANITIES: "Humanities",
  BUSINESS_STUDIES: "Business studies",
};

export function groupLabel(group: string): string {
  return GROUP_LABEL[group] ?? group;
}

/** Ordinal form of a position: 1st, 2nd, 3rd, 4th … 11th, 12th, 13th. */
export function ordinal(position: number): string {
  const remainder10 = position % 10;
  const remainder100 = position % 100;
  if (remainder10 === 1 && remainder100 !== 11) return `${position}st`;
  if (remainder10 === 2 && remainder100 !== 12) return `${position}nd`;
  if (remainder10 === 3 && remainder100 !== 13) return `${position}rd`;
  return `${position}th`;
}

/** "*" marks a fourth subject and "^" an additional one. */
export function subjectSuffix(cell: StudentSubjectCell): string {
  if (cell.type === "FOURTH") return " *";
  if (cell.type === "ADDITIONAL") return " ^";
  return "";
}

export type BoundPair = {
  /** Both paper ids, sorted and joined with ":"; the key used in the result. */
  key: string;
  subjectIds: [string, string];
  /** Id of the paper that comes first in the subject order. */
  firstId: string;
  /** Id of the paper that comes second; the combined column follows it. */
  secondId: string;
  label: string;
};

/**
 * The two-paper subjects of an exam whose combined marks count as one
 * subject. Only pairs with both papers in the exam are bound.
 */
export function boundPairs(results: ExamResults): BoundPair[] {
  const names = new Map(results.subjects.map((subject) => [subject.subjectId, subject.name]));
  const ids = new Set(results.subjects.map((subject) => subject.subjectId));
  const pairs: BoundPair[] = [];
  for (const subject of results.subjects) {
    const partner = subject.boundSubjectId;
    if (!partner || partner === subject.subjectId || !ids.has(partner)) continue;
    const key = [subject.subjectId, partner].sort().join(":");
    if (pairs.some((pair) => pair.key === key)) continue;
    pairs.push({
      key,
      subjectIds: [subject.subjectId, partner],
      firstId: subject.subjectId,
      secondId: partner,
      label: [subject.name, names.get(partner) ?? partner].join(" & "),
    });
  }
  return pairs;
}

/** The combined outcome of a bound pair for one student, when both count. */
export function boundOutcome(row: StudentResultRow, pair: BoundPair) {
  return row.overall.combined.find(
    (item) => item.boundGroup === pair.key && item.type === "MAJOR",
  );
}

/** A mark without trailing zeros: 80, 72.5, 61.25. */
export function formatMark(value: number): string {
  return Number.isInteger(value) ? String(value) : String(round2(value));
}

/**
 * Text of one subject cell. With details, the component (or term) marks come
 * first, one per line, then the total and grade.
 */
export function cellText(
  cell: StudentSubjectCell | undefined,
  details: boolean,
): string {
  if (!cell || !cell.entered) return "-";
  if (cell.absent) return "Absent";
  const lines: string[] = [];
  if (details) {
    if (cell.terms.length > 1) {
      for (const term of cell.terms) {
        lines.push(`${term.examName}: ${term.totalMark == null ? "-" : formatMark(term.totalMark)}`);
      }
    } else {
      for (const component of cell.components) {
        if (component.raw == null) continue;
        lines.push(
          component.converted == null || component.converted === component.raw
            ? `${component.key} ${formatMark(component.raw)}`
            : `${component.key} ${formatMark(component.raw)} = ${formatMark(component.converted)}`,
        );
      }
    }
  }
  lines.push(`${formatMark(cell.totalMark)}${cell.type === "FOURTH" ? " *" : cell.type === "ADDITIONAL" ? " ^" : ""}`);
  lines.push(cell.grade);
  return lines.join("\n");
}

type TabulationColumn = {
  kind: "subject" | "combined";
  subjectId?: string;
  pair?: BoundPair;
};

function tabulationColumns(results: ExamResults): TabulationColumn[] {
  const pairs = boundPairs(results);
  const columns: TabulationColumn[] = [];
  for (const subject of results.subjects) {
    columns.push({ kind: "subject", subjectId: subject.subjectId });
    // The combined column follows the second of the two papers.
    const pair = pairs.find((candidate) => candidate.secondId === subject.subjectId);
    if (pair) columns.push({ kind: "combined", pair });
  }
  return columns;
}

export function tabulationSheet(results: ExamResults, details: boolean): ExportSheet {
  const columns = tabulationColumns(results);
  const names = new Map(results.subjects.map((subject) => [subject.subjectId, subject]));
  const fixed = [
    { text: "Student ID", rowSpan: 2 },
    { text: "Student Name", rowSpan: 2 },
  ] as ExportHeaderCell[];
  const tail = [
    { text: "Total Mark", rowSpan: 2 },
    { text: "GPA", rowSpan: 2 },
    { text: "Position", rowSpan: 2 },
  ] as ExportHeaderCell[];

  const first = [
    ...fixed,
    ...columns.map((column) =>
      column.kind === "subject"
        ? ({ text: names.get(column.subjectId ?? "")?.name ?? "" } as ExportHeaderCell)
        : ({ text: `Combined: ${column.pair?.label ?? ""}` } as ExportHeaderCell),
    ),
    ...tail,
  ];
  const second = columns.map((column) =>
    column.kind === "subject"
      ? { text: `Full ${formatMark(names.get(column.subjectId ?? "")?.fullMark ?? 0)}` }
      : { text: "Both papers" },
  );

  const rows = results.rows.map((row) => {
    const cells: ExportCell[] = [`${row.code}\n${row.houseName}`, `${row.name}\n(Roll ${row.roll})`];
    for (const column of columns) {
      if (column.kind === "subject") {
        cells.push(cellText(row.cells.find((cell) => cell.subjectId === column.subjectId), details));
      } else {
        const outcome = column.pair ? boundOutcome(row, column.pair) : undefined;
        cells.push(outcome ? `${formatMark(outcome.totalMark)}\n${outcome.grade} (GP ${outcome.gradePoint.toFixed(2)})` : "-");
      }
    }
    cells.push(
      formatMark(row.totalMarks),
      row.gpa.toFixed(2),
      row.attended ? (row.position ? ordinal(row.position) : "-") : "Absent",
    );
    return cells;
  });

  return {
    title: "Tabulation Sheet",
    meta: [
      ["Class", results.exam.className],
      ["Exam", results.exam.sheetName],
      ["Attended", String(results.attendedCount)],
      ["Report type", details ? "With marks details" : "Without marks details"],
    ],
    headers: [first, second],
    rows,
    columnCount: columns.length + 5,
  };
}

export type StandingType = "position" | "roll" | "glance";

/** Rows of the standings table, in merit or roll order. */
export function standingRows(results: ExamResults, type: StandingType): StudentResultRow[] {
  const complete = results.rows.filter((row) => !row.incomplete);
  const byPosition = [...complete].sort((a, b) => a.position - b.position);
  const incomplete = results.rows
    .filter((row) => row.incomplete)
    .sort((a, b) => a.roll - b.roll);
  return type === "roll"
    ? [...results.rows].sort((a, b) => a.roll - b.roll)
    : [...byPosition, ...incomplete];
}

export function standingCells(row: StudentResultRow): ExportCell[] {
  return [
    row.attended ? (row.position ? ordinal(row.position) : "-") : "Absent",
    row.roll,
    row.code,
    row.name,
    row.houseName,
    groupLabel(row.group),
    formatMark(row.totalMarks),
    row.letterGrade,
    row.gpa.toFixed(2),
    !row.attended ? "N/A" : row.status,
    `${row.obtainedPct}% (${formatMark(row.totalMarks)} / ${formatMark(row.totalExamMarks)})`,
    row.failedCount,
  ];
}

export function standingsSheet(results: ExamResults, type: StandingType): ExportSheet {
  return {
    title: "Standings",
    meta: [
      ["Class", results.exam.className],
      ["Exam", results.exam.sheetName],
      ["Order", type === "position" ? "Merit position" : type === "roll" ? "Roll" : "At a glance"],
    ],
    headers: [
      [
        "Merit Position",
        "Roll",
        "Student Code",
        "Student Name",
        "Section",
        "Group",
        "Total Mark",
        "Grade",
        "GPA",
        "Status",
        "Obtained Mark %",
        "Fail Count",
      ].map((text) => ({ text })),
    ],
    rows: standingRows(results, type).map(standingCells),
    columnCount: 12,
  };
}

export type SummaryCount = {
  key: string;
  label: string;
  total: number;
  attended: number;
  passed: number;
  failed: number;
  gradeCounts: Record<Grade, number>;
  passPct: number;
};

function summaryOf(key: string, label: string, rows: StudentResultRow[]): SummaryCount {
  const gradeCounts = Object.fromEntries(GRADE_ORDER.map((grade) => [grade, 0])) as Record<
    Grade,
    number
  >;
  let attended = 0;
  let passed = 0;
  for (const row of rows) {
    if (!row.attended || row.incomplete) continue;
    attended += 1;
    if (row.status === "PASS") passed += 1;
    gradeCounts[row.letterGrade as Grade] += 1;
  }
  return {
    key,
    label,
    total: rows.length,
    attended,
    passed,
    failed: attended - passed,
    gradeCounts,
    passPct: attended > 0 ? Math.round((passed * 10000) / attended) / 100 : 0,
  };
}

export type TopGroup = { key: string; label: string; rows: StudentResultRow[] };

/**
 * The best students per group (or per section), plus the summary counts of
 * each group and of the whole class.
 */
export function topStudents(
  results: ExamResults,
  filterType: "group" | "section",
  topCount: number,
): { groups: TopGroup[]; summaries: SummaryCount[] } {
  const buckets = new Map<string, StudentResultRow[]>();
  for (const row of results.rows) {
    const key = filterType === "section" ? row.houseId : row.group;
    buckets.set(key, [...(buckets.get(key) ?? []), row]);
  }
  // "Common" only stands alone when the class has no other group.
  if (filterType === "group" && buckets.size > 1) buckets.delete("COMMON");
  const ordered = [...buckets.entries()].sort(([a], [b]) => {
    const label = (key: string) =>
      filterType === "section"
        ? results.rows.find((row) => row.houseId === key)?.houseName ?? key
        : groupLabel(key);
    return label(a).localeCompare(label(b));
  });
  const limit = Math.max(1, Math.min(100, Math.floor(topCount) || 3));
  const groups = ordered.map(([key, rows]) => ({
    key,
    label:
      filterType === "section"
        ? (rows[0]?.houseName ?? key)
        : groupLabel(key),
    rows: rows
      .filter((row) => !row.incomplete)
      .sort((a, b) => a.position - b.position)
      .slice(0, limit),
  }));
  const summaries = groups.map((group) =>
    summaryOf(group.key, group.label, buckets.get(group.key) ?? []),
  );
  summaries.push(summaryOf("total", "Total", results.rows));
  return { groups, summaries };
}

export type SubjectGradeRow = {
  subjectId: string;
  name: string;
  /** Students with the chosen grade, in roll order. */
  students: Array<{ roll: number; name: string }>;
  grade: string;
};

/** Per subject, the students whose grade is the chosen one ("all" lists every grade). */
export function subjectGrades(
  results: ExamResults,
  grade: Grade | "all",
): SubjectGradeRow[] {
  const rows: SubjectGradeRow[] = [];
  for (const subject of results.subjects) {
    const students: SubjectGradeRow["students"] = [];
    const grades = new Set<string>();
    for (const row of results.rows) {
      const cell = row.cells.find((item) => item.subjectId === subject.subjectId);
      if (!cell?.entered) continue;
      const cellGrade = cell.absent ? "F" : cell.grade;
      if (grade === "all" || cellGrade === grade) {
        students.push({ roll: row.roll, name: row.name });
        grades.add(cellGrade);
      }
    }
    if (students.length === 0) continue;
    students.sort((a, b) => a.roll - b.roll);
    rows.push({
      subjectId: subject.subjectId,
      name: subject.name,
      students,
      grade: grade === "all" ? (grades.size === 1 ? [...grades][0] : "Mixed") : grade,
    });
  }
  return rows;
}

export type FailGroup = {
  subjectCount: number;
  rows: StudentResultRow[];
};

export type FailSubject = { subjectId: string; name: string; rows: StudentResultRow[] };

/**
 * Students who failed at least one compulsory subject, either grouped by how
 * many subjects they failed or listed under each subject.
 */
export function failReport(
  results: ExamResults,
  mode: "byCount" | "bySubject",
): { overview: SummaryCount; byCount: FailGroup[]; bySubject: FailSubject[] } {
  const overview = summaryOf("total", "Total", results.rows);
  const failed = results.rows.filter(
    (row) => row.attended && row.failedCount > 0,
  );
  const byCount = [...new Set(failed.map((row) => row.failedCount))]
    .sort((a, b) => a - b)
    .map((subjectCount) => ({
      subjectCount,
      rows: failed.filter((row) => row.failedCount === subjectCount),
    }));
  const bySubject = results.subjects
    .map((subject) => ({
      subjectId: subject.subjectId,
      name: subject.name,
      rows: failed.filter((row) =>
        row.failedSubjects.some(
          (name) => name === subject.name || name.includes(` & ${subject.name}`) || name.includes(`${subject.name} &`),
        ),
      ),
    }))
    .filter((subject) => subject.rows.length > 0);
  return { overview, byCount, bySubject };
}

const summaryRows = (summaries: SummaryCount[]): ExportCell[][] => {
  const line = (label: string, pick: (summary: SummaryCount) => number | string) => [
    label,
    ...summaries.map((summary) => pick(summary)),
  ] as ExportCell[];
  return [
    line("Total examinees", (summary) => summary.total),
    line("Present examinees", (summary) => summary.attended),
    line("Absent examinees", (summary) => summary.total - summary.attended),
    line("Passed", (summary) => summary.passed),
    line("Failed", (summary) => summary.failed),
    ...GRADE_ORDER.map((grade) =>
      line(grade, (summary) => summary.gradeCounts[grade]),
    ),
    line("Pass percent", (summary) => `${summary.passPct}%`),
  ];
};

export function topStudentsSheet(
  results: ExamResults,
  filterType: "group" | "section",
  topCount: number,
): ExportSheet {
  const { groups, summaries } = topStudents(results, filterType, topCount);
  const width = summaries.length + 1;
  return {
    title: "Top Students Result",
    meta: [
      ["Class", results.exam.className],
      ["Exam", results.exam.sheetName],
      ["Top", String(groups[0]?.rows.length ? topCount : topCount)],
      ["By", filterType === "section" ? "Section" : "Group"],
    ],
    headers: [
      [
        { text: "Summary" },
        ...summaries.map((summary) => ({ text: summary.label })),
      ],
    ],
    rows: summaryRows(summaries),
    columnCount: width,
  };
}

export function subjectGradesSheet(
  results: ExamResults,
  grade: Grade | "all",
): ExportSheet {
  const rows = subjectGrades(results, grade);
  return {
    title: "Subject Wise Grade Report",
    meta: [
      ["Class", results.exam.className],
      ["Exam", results.exam.sheetName],
      ["Grade", grade === "all" ? "All" : grade],
    ],
    headers: [["Sl", "Subject name", "Rolls", "Total", "Grade"].map((text) => ({ text }))],
    rows: rows.map((row, index) => [
      index + 1,
      row.name,
      row.students.map((student) => student.roll).join(", "),
      row.students.length,
      row.grade,
    ]),
    columnCount: 5,
  };
}

export function failReportSheet(
  results: ExamResults,
  mode: "byCount" | "bySubject",
): ExportSheet {
  const { overview, byCount, bySubject } = failReport(results, mode);
  const count = mode === "byCount" ? 6 : 5;
  // The counts come first, each on its own line across the table.
  const head: ExportCell[][] = [
    ["Students in class", overview.total],
    ["Attended", overview.attended],
    ["Failed", overview.failed],
    ["Passed", overview.passed],
  ].map(([label, value]) => [label, value, ...Array<ExportCell>(count - 2).fill("")]);
  const body: ExportCell[][] =
    mode === "byCount"
      ? byCount.flatMap((group) =>
          group.rows.map((row) => [
            `${group.subjectCount} subject${group.subjectCount === 1 ? "" : "s"}`,
            row.roll,
            row.code,
            row.name,
            row.houseName,
            row.failedSubjects.join(", "),
          ]),
        )
      : bySubject.flatMap((subject) =>
          subject.rows.map((row) => [subject.name, row.roll, row.code, row.name, row.houseName]),
        );
  return {
    title: "Exam Fail Report",
    meta: [
      ["Class", results.exam.className],
      ["Exam", results.exam.sheetName],
      ["Type", mode === "byCount" ? "Failed in subjects" : "Subject wise failed"],
    ],
    headers: [
      mode === "byCount"
        ? ["Failed in", "Roll", "Student ID", "Student name", "Section", "Failed subject(s)"].map(
            (text) => ({ text }),
          )
        : ["Subject", "Roll", "Student ID", "Student name", "Section"].map((text) => ({ text })),
    ],
    rows: [...head, ...body],
    columnCount: count,
  };
}
