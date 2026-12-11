import "server-only";
import { prisma } from "@/lib/db";
import type { GroupType } from "@prisma/client";

export type ClassTestScope = {
  classId: string;
  houseId: string | null;
  group: GroupType | null;
  subjectId: string;
};

/**
 * Students a class test is taken by: the class, narrowed to the test's
 * section and group when they are set. Once anyone is enrolled in the
 * subject, only the students taking it are listed.
 */
export async function classTestStudents(projectId: string, test: ClassTestScope) {
  const enrolled = await prisma.studentSubject.count({
    where: { projectId, subjectId: test.subjectId },
  });
  return prisma.student.findMany({
    where: {
      projectId,
      classId: test.classId,
      deletedAt: null,
      ...(test.houseId ? { houseId: test.houseId } : {}),
      ...(test.group && test.group !== "COMMON" ? { group: test.group } : {}),
      ...(enrolled > 0 ? { subjects: { some: { subjectId: test.subjectId } } } : {}),
    },
    orderBy: { roll: "asc" },
  });
}

/** "HH:MM" or null. */
export function normalizeTime(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : null;
}
