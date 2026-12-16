import { notFound } from "next/navigation";
import type { GroupType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { currentClassScope, isClassAllowed } from "@/lib/class-scope";
import { getExamResults, filterExamResults, type ExamResults, type StudentResultRow } from "@/lib/results";
import { qrDataUrl } from "@/lib/qr";

export type ReportOption = { id: string; label: string; classId?: string };

/** Class, exam, section and group choices of one institution for the report filters. */
export async function reportOptions(projectId: string) {
  const scope = await currentClassScope(projectId);
  const [classes, exams, sections] = await Promise.all([
    prisma.class.findMany({
      where: { projectId, deletedAt: null, ...(scope ? { id: { in: scope } } : {}) },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.exam.findMany({
      where: { projectId, deletedAt: null, ...(scope ? { classId: { in: scope } } : {}) },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      select: { id: true, name: true, classId: true, category: true },
    }),
    prisma.house.findMany({
      where: { projectId, deletedAt: null, ...(scope ? { classId: { in: scope } } : {}) },
      orderBy: { order: "asc" },
      select: { id: true, name: true, classId: true },
    }),
  ]);
  return {
    classes: classes.map((cls) => ({ id: cls.id, label: cls.name })),
    exams: exams.map((exam) => ({
      id: exam.id,
      label: exam.category === "MODEL_TEST" ? `${exam.name} (model test)` : exam.name,
      classId: exam.classId,
    })),
    sections: sections.map((house) => ({
      id: house.id,
      label: house.name,
      classId: house.classId,
    })),
  };
}

/** Heading and contact details printed on every report. */
export async function reportOrg(projectId: string) {
  const settings = await prisma.projectSetting.findUnique({ where: { projectId } });
  return {
    name: settings?.orgName ?? "",
    address: settings?.address,
    phone: settings?.phone,
    email: settings?.email,
    eiin: settings?.eiin,
    logoUrl: settings?.logoUrl,
    headerUrl: settings?.headerUrl,
    signatureUrl: settings?.signatureUrl,
    principalName: settings?.principalName,
  };
}

/**
 * Loads the result of the requested exam, narrowed to a section and group,
 * or null before an exam is chosen. Throws not-found for an exam of another
 * institution.
 */
export async function loadReport(
  projectId: string,
  query: { examId?: string; houseId?: string; group?: string },
): Promise<ExamResults | null> {
  const examId = query.examId ?? "";
  if (!examId) return null;
  const results = await getExamResults(projectId, examId);
  if (!results) notFound();
  const scope = await currentClassScope(projectId);
  if (!isClassAllowed(scope, results.exam.classId)) notFound();
  return filterExamResults(results, {
    houseId: query.houseId || null,
    group: (query.group || null) as GroupType | null,
  });
}

/**
 * QR code printed on a marksheet. It carries the facts a reader checks —
 * who sat which exam and with what result — and is drawn locally, so no
 * student detail leaves the server to build it.
 */
export async function transcriptQr(results: ExamResults, row: StudentResultRow) {
  return qrDataUrl(
    JSON.stringify({
      v: 1,
      id: row.code,
      name: row.name,
      exam: results.exam.sheetName,
      class: results.exam.className,
      roll: row.roll,
      gpa: row.gpa.toFixed(2),
      result: row.status,
      position: row.positionInGroup,
    }),
    120,
  );
}
