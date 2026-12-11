import "server-only";
import type { AdmitCardDocumentProps } from "@/components/print/admit-card";
import { prisma } from "@/lib/db";
import {
  loadAdmitCardSettings,
  loadExamDocuments,
  requestOrigin,
  type AdmitCardSettings,
  type ExamDocumentData,
} from "@/lib/exam-documents";
import { admitSchedule, studentRoom, type SheetStudent } from "@/lib/exam-sheets";
import { groupLabel } from "@/lib/academic";
import { admitVerifyQuery } from "@/lib/admit-verify";
import { qrDataUrl } from "@/lib/qr";
import { reportOrg } from "@/lib/report-data";

export type AdmitCardProps = AdmitCardDocumentProps;

export type StudentAdmitCards = {
  settings: AdmitCardSettings;
  exams: Array<{ id: string; name: string; card: AdmitCardProps }>;
};

/**
 * One student's admit card for each exam of their class that is shown in
 * lists — newest first — and that the student sits. A model test is skipped
 * when the student was not chosen for it.
 */
export async function studentAdmitCards(
  projectId: string,
  slug: string,
  studentId: string,
  classId: string,
): Promise<StudentAdmitCards> {
  const exams = await prisma.exam.findMany({
    where: { projectId, classId, deletedAt: null, isVisible: true, isCombined: false },
    select: { id: true, name: true, resultSheetName: true, startDate: true },
  });
  // Dated exams come first, the latest date on top.
  exams.sort(
    (a, b) => (b.startDate?.getTime() ?? 0) - (a.startDate?.getTime() ?? 0),
  );

  const list: StudentAdmitCards["exams"] = [];
  let settings: AdmitCardSettings | null = null;
  for (const exam of exams) {
    const data = await loadExamDocuments(projectId, exam.id);
    const student = data?.students.find((row) => row.id === studentId);
    if (!data || !student) continue;
    const rows = await prisma.admitCard.findMany({
      where: { projectId, examId: exam.id, studentId },
      select: { studentId: true, cardNumber: true },
    });
    const built = await buildAdmitCards(projectId, slug, data, [student], rows);
    settings ??= built.settings;
    list.push({ id: exam.id, name: exam.resultSheetName || exam.name, card: built.cards[0] });
  }
  return { settings: settings ?? (await loadAdmitCardSettings(projectId)), exams: list };
}

/**
 * The admit cards of an exam for the given students. Each card carries a QR
 * code that opens its verification page.
 */
export async function buildAdmitCards(
  projectId: string,
  slug: string,
  exam: ExamDocumentData,
  students: SheetStudent[],
  cards: Array<{ studentId: string; cardNumber: string }> = [],
): Promise<{ settings: AdmitCardSettings; cards: AdmitCardProps[] }> {
  const [org, settings, origin] = await Promise.all([
    reportOrg(projectId),
    loadAdmitCardSettings(projectId),
    requestOrigin(),
  ]);
  const numbers = new Map(cards.map((card) => [card.studentId, card.cardNumber]));

  const built: AdmitCardProps[] = [];
  for (const student of students) {
    const query = admitVerifyQuery(student.id, exam.exam.id);
    const qrUrl = query
      ? await qrDataUrl(
          `${origin}/t/${slug}/portal/admit-card/verify?${query}`,
          176,
        )
      : null;
    built.push({
      org,
      settings,
      examName: exam.exam.sheetName,
      student: {
        name: student.name,
        code: student.code,
        className: exam.exam.className,
        roll: student.roll,
        section: student.houseName,
        group: groupLabel(student.group),
        photoUrl: student.photoUrl,
      },
      room: studentRoom(exam.routines, student),
      schedule: admitSchedule(exam.subjects, exam.routines, student),
      cardNumber: numbers.get(student.id) ?? null,
      qrUrl,
    });
  }
  return { settings, cards: built };
}
