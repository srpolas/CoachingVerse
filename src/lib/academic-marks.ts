import { prisma } from "@/lib/db";
import type { RecordedMarks } from "@/lib/academic";

/**
 * Marks recorded per component of a subject across every exam, used to warn
 * before a component is removed from the subject.
 */
export async function recordedMarksByComponent(
  projectId: string,
  subjectId: string,
): Promise<RecordedMarks> {
  const rows = await prisma.$queryRaw<
    Array<{ componentKey: string; students: bigint; entries: bigint }>
  >`
    SELECT d."componentKey",
           COUNT(DISTINCT m."studentId") AS students,
           COUNT(d."id") AS entries
    FROM "ExamMarkDetail" d
    JOIN "ExamMark" m ON m."id" = d."examMarkId"
    WHERE m."projectId" = ${projectId}
      AND m."subjectId" = ${subjectId}
      AND d."marks" IS NOT NULL
    GROUP BY d."componentKey"
  `;
  const out: RecordedMarks = {};
  for (const row of rows) {
    out[row.componentKey] = {
      students: Number(row.students),
      entries: Number(row.entries),
    };
  }
  return out;
}
