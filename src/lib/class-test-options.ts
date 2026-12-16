import "server-only";
import { prisma } from "@/lib/db";
import { currentClassScope } from "@/lib/class-scope";
import { testSuffix } from "@/lib/class-test-reports";

export type ClassTestOptions = {
  classes: Array<{ id: string; label: string }>;
  /** Exams that are not combined results; combined ones have no marks of their own. */
  exams: Array<{ id: string; label: string; classId: string }>;
  sections: Array<{ id: string; label: string; classId: string }>;
  /** Routine names with the class and exam they belong to. */
  suffixes: Array<{ value: string; classId: string; examId: string }>;
};

/** The choices the class-test pages filter by. */
export async function classTestOptions(projectId: string): Promise<ClassTestOptions> {
  const scope = await currentClassScope(projectId);
  const [classes, exams, sections, tests] = await Promise.all([
    prisma.class.findMany({
      where: { projectId, deletedAt: null, ...(scope ? { id: { in: scope } } : {}) },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.exam.findMany({
      where: {
        projectId,
        deletedAt: null,
        isCombined: false,
        ...(scope ? { classId: { in: scope } } : {}),
      },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      select: { id: true, name: true, resultSheetName: true, classId: true },
    }),
    prisma.house.findMany({
      where: { projectId, deletedAt: null, ...(scope ? { classId: { in: scope } } : {}) },
      orderBy: { order: "asc" },
      select: { id: true, name: true, classId: true },
    }),
    prisma.classTestExam.findMany({
      where: {
        projectId,
        deletedAt: null,
        mainExamId: { not: null },
        ...(scope ? { classId: { in: scope } } : {}),
      },
      select: {
        testName: true,
        classId: true,
        mainExamId: true,
        subject: { select: { name: true } },
      },
    }),
  ]);

  const suffixes = new Map<string, { value: string; classId: string; examId: string }>();
  for (const test of tests) {
    if (!test.mainExamId) continue;
    const value = testSuffix(test.testName, test.subject.name);
    suffixes.set(`${test.classId}:${test.mainExamId}:${value.toLowerCase()}`, {
      value,
      classId: test.classId,
      examId: test.mainExamId,
    });
  }

  return {
    classes: classes.map((cls) => ({ id: cls.id, label: cls.name })),
    exams: exams.map((exam) => ({
      id: exam.id,
      label: exam.resultSheetName || exam.name,
      classId: exam.classId,
    })),
    sections: sections.map((section) => ({
      id: section.id,
      label: section.name,
      classId: section.classId,
    })),
    suffixes: [...suffixes.values()].sort((a, b) => a.value.localeCompare(b.value)),
  };
}
