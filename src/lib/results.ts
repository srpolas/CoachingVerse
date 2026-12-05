import "server-only";
import { prisma } from "@/lib/db";
import {
  computeOverallResult,
  rankStudents,
  type OverallResult,
  type StudentSubjectType,
} from "@/lib/grading";

export type SubjectColumn = {
  subjectId: string;
  name: string;
  code: string | null;
  fullMark: number;
  boundSubjectId: string | null;
};

export type StudentSubjectCell = {
  subjectId: string;
  totalMark: number;
  grade: string;
  gradePoint: number;
  passed: boolean;
  type: StudentSubjectType;
  /** False when no mark row exists yet — the result is not complete. */
  entered: boolean;
};

export type StudentResultRow = {
  id: string;
  code: string;
  roll: number;
  name: string;
  classId: string;
  houseName: string;
  group: string;
  cells: StudentSubjectCell[];
  overall: OverallResult;
  position: number;
  /** True when at least one enrolled subject has no mark yet. */
  incomplete: boolean;
};

export type ExamResults = {
  exam: {
    id: string;
    name: string;
    code: string;
    className: string;
    mainResultPublished: boolean;
  };
  subjects: SubjectColumn[];
  rows: StudentResultRow[];
};

export async function getExamResults(
  projectId: string,
  examId: string,
): Promise<ExamResults | null> {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, projectId, deletedAt: null },
    include: { class: true },
  });
  if (!exam) return null;

  const [examSubjects, students, marks] = await Promise.all([
    prisma.examSubject.findMany({
      where: { projectId, examId },
      include: { subject: true },
      orderBy: { createdAt: "asc" },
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
    prisma.examMark.findMany({ where: { projectId, examId } }),
  ]);

  const markKey = (studentId: string, subjectId: string) =>
    `${studentId}:${subjectId}`;
  const markMap = new Map(
    marks.map((mark) => [markKey(mark.studentId, mark.subjectId), mark]),
  );

  const subjects: SubjectColumn[] = examSubjects.map((examSubject) => ({
    subjectId: examSubject.subjectId,
    name: examSubject.subject.name,
    code: examSubject.subject.code,
    fullMark: Number(examSubject.fullMark),
    boundSubjectId: examSubject.subject.bindSubjectId,
  }));

  // A bound (two-paper) subject links both ways, even if only one side carries
  // the bindSubjectId pointer.
  const boundPartner = new Map<string, string>();
  for (const examSubject of examSubjects) {
    const partner = examSubject.subject.bindSubjectId;
    if (!partner) continue;
    boundPartner.set(examSubject.subjectId, partner);
    if (!boundPartner.has(partner)) boundPartner.set(partner, examSubject.subjectId);
  }

  const rows = students.map((student) => {
    const enrollment = new Map(
      student.subjects.map((row) => [row.subjectId, row.type]),
    );
    const cells: StudentSubjectCell[] = [];
    const outcomes = [];

    for (const examSubject of examSubjects) {
      // If the student has explicit subject enrollments, only include those.
      if (enrollment.size > 0 && !enrollment.has(examSubject.subjectId)) {
        continue;
      }
      const type: StudentSubjectType =
        (enrollment.get(examSubject.subjectId) as
          | StudentSubjectType
          | undefined) ?? "MAJOR";
      const mark = markMap.get(
        markKey(student.id, examSubject.subjectId),
      );
      const entered = Boolean(mark);
      const totalMark = mark ? Number(mark.totalMark ?? 0) : 0;
      const grade = mark?.grade ?? "F";
      const gradePoint = mark ? Number(mark.gradePoint ?? 0) : 0;
      const passed = entered && grade !== "F";

      cells.push({
        subjectId: examSubject.subjectId,
        totalMark,
        grade,
        gradePoint,
        passed,
        type,
        entered,
      });

      // Unentered subjects must not drag the result down; they mark it incomplete.
      if (entered && type !== "ADDITIONAL") {
        outcomes.push({
          subjectId: examSubject.subjectId,
          type,
          totalMark,
          fullMark: Number(examSubject.fullMark),
          gradePoint,
          passed,
          boundGroup: boundPartner.has(examSubject.subjectId)
            ? [examSubject.subjectId, boundPartner.get(examSubject.subjectId)]
                .sort()
                .join(":")
            : undefined,
        });
      }
    }

    const overall = computeOverallResult(outcomes);
    const enteredCount = cells.filter((cell) => cell.entered).length;
    const incomplete = enteredCount < cells.length;
    return {
      id: student.id,
      studentId: student.id,
      code: student.code,
      roll: student.roll,
      name: student.name,
      classId: student.classId,
      houseName: student.house.name,
      group: student.group,
      cells,
      overall,
      status: overall.status,
      gpa: overall.gpa,
      totalMarks: overall.totalMarks,
      incomplete,
    };
  });

  // Only complete results get a merit position; incomplete ones are unranked.
  const complete = rows.filter((row) => !row.incomplete);
  const incompleteRows = rows
    .filter((row) => row.incomplete)
    .sort((a, b) => a.roll - b.roll)
    .map((row) => ({ ...row, position: 0 }));
  const ranked = [...rankStudents(complete), ...incompleteRows];

  return {
    exam: {
      id: exam.id,
      name: exam.name,
      code: exam.code,
      className: exam.class.name,
      mainResultPublished: exam.mainResultPublished,
    },
    subjects,
    rows: ranked,
  };
}

export function findStudentResult(
  results: ExamResults,
  studentId: string,
): StudentResultRow | undefined {
  return results.rows.find((row) => row.id === studentId);
}
