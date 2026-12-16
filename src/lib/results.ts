import "server-only";
import type { GroupType } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  calculateSubject,
  computeOverallResult,
  gradeForPercentage,
  rankStudents,
  type OverallResult,
  type OverallSubjectOutcome,
  type StudentSubjectType,
  type SubjectConfig,
} from "@/lib/grading";

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** How one student did on one component (paper part) of a subject. */
export type ComponentCell = {
  key: string;
  label: string;
  totalMark: number;
  passMark: number;
  convertTo: number | null;
  raw: number | null;
  converted: number | null;
};

/** A subject's mark in one of the exams a combined result is built from. */
export type TermMark = {
  examId: string;
  examName: string;
  weight: number;
  totalMark: number | null;
};

export type StudentSubjectCell = {
  subjectId: string;
  totalMark: number;
  fullMark: number;
  overallPassMark: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
  type: StudentSubjectType;
  /** False when no mark row exists yet — the result is not complete. */
  entered: boolean;
  absent: boolean;
  components: ComponentCell[];
  terms: TermMark[];
  /** Highest total in the class for this subject. */
  highest: number | null;
};

export type StudentResultRow = {
  id: string;
  code: string;
  roll: number;
  name: string;
  classId: string;
  houseId: string;
  houseName: string;
  group: GroupType;
  session: string | null;
  gender: string | null;
  religion: string | null;
  photoUrl: string | null;
  guardianMobile: string | null;
  cells: StudentSubjectCell[];
  overall: OverallResult;
  status: "PASS" | "FAIL";
  gpa: number;
  totalMarks: number;
  /** True when at least one enrolled subject has no mark yet. */
  incomplete: boolean;
  /** True when the student sat at least one subject. */
  attended: boolean;
  letterGrade: string;
  failedSubjects: string[];
  failedCount: number;
  /** Marks the compulsory and fourth subjects are marked out of. */
  totalExamMarks: number;
  obtainedPct: number;
  /** Merit positions; 0 when the result is incomplete and not ranked. */
  position: number;
  positionInSection: number;
  positionInGroup: number;
};

export type SubjectColumn = {
  subjectId: string;
  name: string;
  code: string | null;
  fullMark: number;
  boundSubjectId: string | null;
};

export type TermInfo = { examId: string; examName: string; weight: number };

type TermPlan = { examId: string; weight: number };

export type ExamResults = {
  exam: {
    id: string;
    name: string;
    /** Heading printed on transcripts; the exam name when none was set. */
    sheetName: string;
    code: string;
    /** The class the exam belongs to; set by getExamResults. */
    classId?: string;
    className: string;
    category: string;
    mainResultPublished: boolean;
    /** True when the result merges the marks of other exams. */
    isCombined: boolean;
  };
  subjects: SubjectColumn[];
  /** The exams a combined result is built from; empty for a normal exam. */
  terms: TermInfo[];
  rows: StudentResultRow[];
  attendedCount: number;
};

export type ResultFilter = {
  houseId?: string | null;
  group?: GroupType | null;
};

/** Overall letter grade derived from the GPA, as printed on reports. */
export function letterGradeFor(gpa: number, status: "PASS" | "FAIL", attended: boolean): string {
  if (!attended) return "N/A";
  if (status === "FAIL") return "F";
  if (gpa >= 5) return "A+";
  if (gpa >= 4) return "A";
  if (gpa >= 3.5) return "A-";
  if (gpa >= 3) return "B";
  if (gpa >= 2) return "C";
  if (gpa >= 1) return "D";
  return "F";
}

type ConnectedExam = { examId: string; weight: number };

/**
 * The exams a combined result adds up, with their weights. A single
 * connected exam is joined by the exam's own marks; the weights then share
 * the 100 per cent between them.
 */
export function resultTerms(exam: {
  id: string;
  name: string;
  isCombined: boolean;
  connectedExamIds: unknown;
}): TermPlan[] {
  if (!exam.isCombined) return [];
  const raw = exam.connectedExamIds;
  const connected: ConnectedExam[] = Array.isArray(raw)
    ? raw
        .map((item) => {
          const record = (item ?? {}) as Record<string, unknown>;
          const weight = Number(record.weight);
          return {
            examId: String(record.examId ?? ""),
            weight: Number.isFinite(weight) ? weight : 0,
          };
        })
        .filter((item) => item.examId)
        .slice(0, 6)
    : [];
  const used = connected.reduce((sum, item) => sum + item.weight, 0);
  if (connected.length === 1 || used < 100) {
    return [...connected, { examId: exam.id, weight: 100 - used }];
  }
  return connected;
}

type LoadedExamSubject = {
  subjectId: string;
  fullMark: PrismaDecimal;
  overallPassMark: PrismaDecimal;
  passingType: "OVERALL" | "INDIVIDUAL";
  subject: { name: string; code: string | null; bindSubjectId: string | null };
  components: Array<{
    componentKey: string;
    label: string;
    totalMark: PrismaDecimal;
    passMark: PrismaDecimal;
    convertTo: PrismaDecimal | null;
  }>;
};
type PrismaDecimal = { toString(): string };

function graded(
  examSubject: LoadedExamSubject,
  marks: Array<{ key: string; raw: number | null }>,
  isAbsent: boolean,
) {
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
  return calculateSubject(
    config,
    marks.map((mark) => ({ key: mark.key, marks: mark.raw })),
    isAbsent,
  );
}

export async function getExamResults(
  projectId: string,
  examId: string,
): Promise<ExamResults | null> {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, projectId, deletedAt: null },
    include: { class: { select: { name: true } } },
  });
  if (!exam) return null;

  const termPlan = resultTerms(exam);
  const termExamIds = termPlan.map((term) => term.examId);
  const modelTest = exam.category === "MODEL_TEST";

  const [examSubjects, students, marks, enrolled, termExams] = await Promise.all([
    prisma.examSubject.findMany({
      where: { projectId, examId },
      include: {
        subject: { select: { name: true, code: true, bindSubjectId: true } },
        components: { orderBy: { order: "asc" } },
      },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),
    prisma.student.findMany({
      where: {
        projectId,
        classId: exam.classId,
        status: "ACTIVE",
        deletedAt: null,
      },
      include: {
        house: { select: { name: true } },
        subjects: true,
      },
      orderBy: { roll: "asc" },
    }),
    prisma.examMark.findMany({
      where: { projectId, examId: { in: [exam.id, ...termExamIds] } },
      include: { details: true },
    }),
    modelTest
      ? prisma.examStudent.findMany({
          where: { projectId, examId },
          select: { studentId: true },
        })
      : Promise.resolve([]),
    prisma.exam.findMany({
      where: { projectId, id: { in: termExamIds } },
      select: { id: true, name: true },
    }),
  ]);

  // A model test is sat by the students chosen for it.
  const enrolledIds = new Set(enrolled.map((row) => row.studentId));
  const roster =
    modelTest && enrolledIds.size > 0
      ? students.filter((student) => enrolledIds.has(student.id))
      : students;

  const termNames = new Map(termExams.map((row) => [row.id, row.name]));
  const terms: TermInfo[] = termPlan.map((term) => ({
    examId: term.examId,
    examName: termNames.get(term.examId) ?? exam.name,
    weight: term.weight,
  }));

  const markKey = (exam: string, studentId: string, subjectId: string) =>
    `${exam}:${studentId}:${subjectId}`;
  const markMap = new Map(
    marks.map((mark) => [markKey(mark.examId, mark.studentId, mark.subjectId), mark]),
  );

  const subjects: SubjectColumn[] = examSubjects.map((examSubject) => ({
    subjectId: examSubject.subjectId,
    name: examSubject.subject.name,
    code: examSubject.subject.code,
    fullMark: Number(examSubject.fullMark),
    boundSubjectId: examSubject.subject.bindSubjectId,
  }));
  const examSubjectIds = new Set(examSubjects.map((row) => row.subjectId));

  const rows: StudentResultRow[] = roster.map((student) => {
    const enrollment = new Map(
      student.subjects.map((row) => [row.subjectId, row.type]),
    );
    const cells: StudentSubjectCell[] = [];
    const outcomes: OverallSubjectOutcome[] = [];

    for (const examSubject of examSubjects) {
      // If the student has explicit subject enrollments, only include those.
      if (enrollment.size > 0 && !enrollment.has(examSubject.subjectId)) {
        continue;
      }
      const type: StudentSubjectType = enrollment.get(examSubject.subjectId) ?? "MAJOR";
      const ownMark = markMap.get(markKey(exam.id, student.id, examSubject.subjectId));

      // A bound (two-paper) subject links both ways, when both papers are in
      // the exam.
      const partnerId = examSubject.subject.bindSubjectId;
      const boundGroup =
        partnerId &&
        partnerId !== examSubject.subjectId &&
        examSubjectIds.has(partnerId)
          ? [examSubject.subjectId, partnerId].sort().join(":")
          : undefined;

      const componentCells: ComponentCell[] = examSubject.components.map(
        (component) => {
          const detail = ownMark?.details.find(
            (row) => row.componentKey === component.componentKey,
          );
          const raw = detail?.marks == null ? null : Number(detail.marks);
          const totalMark = Number(component.totalMark);
          const convertTo =
            component.convertTo == null ? null : Number(component.convertTo);
          const converted =
            raw == null
              ? null
              : convertTo != null && totalMark > 0
                ? (Math.min(Math.max(raw, 0), totalMark) / totalMark) * convertTo
                : raw;
          return {
            key: component.componentKey,
            label: component.label,
            totalMark,
            passMark: Number(component.passMark),
            convertTo,
            raw,
            converted: converted == null ? null : round2(converted),
          };
        },
      );

      // A combined result adds up the marks of its terms; a normal exam has
      // the one.
      const termMarks: TermMark[] = (
        terms.length > 0 ? terms : [{ examId: exam.id, examName: exam.name, weight: 100 }]
      ).map((term) => ({
        examId: term.examId,
        examName: term.examName,
        weight: term.weight,
        totalMark: (() => {
          const mark = markMap.get(markKey(term.examId, student.id, examSubject.subjectId));
          return mark && !mark.isAbsent ? Number(mark.totalMark ?? 0) : mark ? 0 : null;
        })(),
      }));
      const entered = termMarks.every((term) => term.totalMark != null);
      const absent =
        entered &&
        termMarks.every((term) => {
          const mark = markMap.get(markKey(term.examId, student.id, examSubject.subjectId));
          return mark?.isAbsent ?? false;
        });

      const fullMark = Number(examSubject.fullMark);
      const overallPassMark = Number(examSubject.overallPassMark);
      let totalMark = 0;
      let grade = "F";
      let gradePoint = 0;
      if (entered && !absent) {
        if (terms.length > 0) {
          // The terms are already graded subject totals; their weighted sum is
          // graded against the exam's own full and pass marks.
          totalMark = round2(
            termMarks.reduce(
              (sum, term) => sum + ((term.totalMark ?? 0) * term.weight) / 100,
              0,
            ),
          );
          const percentage = fullMark > 0 ? (totalMark / fullMark) * 100 : totalMark;
          ({ grade, gradePoint } = gradeForPercentage(
            percentage,
            overallPassMark > 0 && fullMark > 0
              ? (overallPassMark / fullMark) * 100
              : 33,
          ));
        } else {
          const result = graded(
            examSubject,
            componentCells.map((cell) => ({ key: cell.key, raw: cell.raw })),
            false,
          );
          totalMark = result.totalMark;
          grade = result.grade;
          gradePoint = result.gradePoint;
        }
      }

      cells.push({
        subjectId: examSubject.subjectId,
        totalMark,
        fullMark,
        overallPassMark,
        grade,
        gradePoint,
        passed: entered && !absent && grade !== "F",
        type,
        entered,
        absent,
        components: componentCells,
        terms: terms.length > 0 ? termMarks : [],
        highest: null,
      });

      // Unentered subjects must not drag the result down; they mark it
      // incomplete.
      if (entered && type !== "ADDITIONAL") {
        outcomes.push({
          subjectId: examSubject.subjectId,
          type,
          totalMark,
          fullMark,
          gradePoint,
          passed: entered && !absent && grade !== "F",
          absent,
          boundGroup,
          overallPassMark,
          passingType: examSubject.passingType,
          components: componentCells.map((cell) => ({
            key: cell.key,
            raw: cell.raw,
            converted: cell.converted ?? 0,
            passMark: cell.passMark,
          })),
        });
      }
    }

    const overall = computeOverallResult(outcomes);
    const enteredCount = cells.filter((cell) => cell.entered).length;
    const incomplete = enteredCount < cells.length;
    const attended = cells.some((cell) => cell.entered && !cell.absent);
    const status = overall.status;
    const nameOf = new Map(subjects.map((subject) => [subject.subjectId, subject.name]));
    const failedSubjects = overall.combined
      .filter((item) => !item.passed && item.type === "MAJOR")
      .map((item) =>
        item.boundGroup && item.boundGroup.includes(":")
          ? item.boundGroup
              .split(":")
              .map((id) => nameOf.get(id) ?? "")
              .filter(Boolean)
              .join(" & ")
          : (nameOf.get(item.subjectId) ?? item.subjectId),
      );
    const totalExamMarks = round2(
      overall.combined
        .filter((item) => item.type === "MAJOR" || item.type === "FOURTH")
        .reduce((sum, item) => sum + item.fullMark, 0),
    );
    return {
      id: student.id,
      code: student.code,
      roll: student.roll,
      name: student.name,
      classId: student.classId,
      houseId: student.houseId,
      houseName: student.house.name,
      group: student.group,
      session: student.session,
      gender: student.gender,
      religion: student.religion,
      photoUrl: student.photoUrl,
      guardianMobile: student.guardianMobile,
      cells,
      overall,
      status,
      gpa: overall.gpa,
      totalMarks: overall.totalMarks,
      incomplete,
      attended,
      letterGrade: letterGradeFor(overall.gpa, status, attended),
      failedSubjects,
      failedCount: failedSubjects.length,
      totalExamMarks,
      obtainedPct:
        totalExamMarks > 0 ? round2((overall.totalMarks / totalExamMarks) * 100) : 0,
      position: 0,
      positionInSection: 0,
      positionInGroup: 0,
    };
  });

  // The highest total per subject is taken over the whole class.
  const highest = new Map<string, number>();
  for (const row of rows) {
    for (const cell of row.cells) {
      if (!cell.entered || cell.absent) continue;
      const best = highest.get(cell.subjectId);
      if (best == null || cell.totalMark > best) {
        highest.set(cell.subjectId, cell.totalMark);
      }
    }
  }
  for (const row of rows) {
    for (const cell of row.cells) {
      cell.highest = highest.get(cell.subjectId) ?? null;
    }
  }

  return {
    exam: {
      id: exam.id,
      name: exam.name,
      sheetName: exam.resultSheetName || exam.name,
      code: exam.code,
      classId: exam.classId,
      className: exam.class.name,
      category: exam.category,
      mainResultPublished: exam.mainResultPublished,
      isCombined: termPlan.length > 0,
    },
    subjects,
    terms,
    rows: withPositions(rows),
    attendedCount: rows.filter((row) => row.attended).length,
  };
}

/**
 * Gives every complete result its merit position in the class, in its
 * section and in its group. Incomplete results are left unranked.
 */
export function withPositions(rows: StudentResultRow[]): StudentResultRow[] {
  const complete = rows.filter((row) => !row.incomplete);
  const positionsBy = (bucketOf: (row: StudentResultRow) => string) => {
    const buckets = new Map<string, StudentResultRow[]>();
    for (const row of complete) {
      const bucket = bucketOf(row);
      buckets.set(bucket, [...(buckets.get(bucket) ?? []), row]);
    }
    const positions = new Map<string, number>();
    for (const bucket of buckets.values()) {
      for (const row of rankStudents(
        bucket.map((member) => ({ ...member, studentId: member.id })),
      )) {
        positions.set(row.id, row.position);
      }
    }
    return positions;
  };
  const inClass = positionsBy(() => "class");
  const inSection = positionsBy((row) => row.houseId);
  const inGroup = positionsBy((row) => (row.group === "COMMON" ? "class" : row.group));
  return rows.map((row) => ({
    ...row,
    position: inClass.get(row.id) ?? 0,
    positionInSection: inSection.get(row.id) ?? 0,
    positionInGroup: inGroup.get(row.id) ?? 0,
  }));
}

/**
 * Narrows a loaded result to one section or group and re-ranks it, so the
 * positions shown are positions within what is on screen.
 */
export function filterExamResults(
  results: ExamResults,
  filter: ResultFilter,
): ExamResults {
  const rows = results.rows.filter(
    (row) =>
      (!filter.houseId || row.houseId === filter.houseId) &&
      (!filter.group || row.group === filter.group),
  );
  return { ...results, rows: withPositions(rows) };
}

export function findStudentResult(
  results: ExamResults,
  studentId: string,
): StudentResultRow | undefined {
  return results.rows.find((row) => row.id === studentId);
}
