import "server-only";
import { headers } from "next/headers";
import type { Gender, Religion } from "@prisma/client";
import { prisma } from "@/lib/db";
import { currentClassScope, isClassAllowed } from "@/lib/class-scope";
import { getTenantSettings, settingBool, settingText } from "@/lib/tenant-settings";
import {
  componentLabel,
  type SheetRoutine,
  type SheetStudent,
  type SheetSubject,
} from "@/lib/exam-sheets";

export type ExamDocumentData = {
  exam: {
    id: string;
    name: string;
    /** The heading printed on documents instead of the name, when set. */
    sheetName: string;
    code: string;
    category: string;
    classId: string;
    className: string;
    startDate: Date | null;
    endDate: Date | null;
  };
  /** Every active student of the class in roll order; a model test lists only those enrolled. */
  students: SheetStudent[];
  subjects: SheetSubject[];
  /** Subject dates and room allocations, oldest entry first. */
  routines: SheetRoutine[];
};

/** Everything the exam sheets, seat tokens and admit cards are printed from. */
export async function loadExamDocuments(
  projectId: string,
  examId: string,
): Promise<ExamDocumentData | null> {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, projectId, deletedAt: null },
    include: { class: { select: { name: true } } },
  });
  if (!exam) return null;
  const scope = await currentClassScope(projectId);
  if (!isClassAllowed(scope, exam.classId)) return null;

  const [subjects, classStudents, routines, enrolled] = await Promise.all([
    prisma.examSubject.findMany({
      where: { projectId, examId },
      include: {
        subject: { select: { name: true, code: true } },
        components: {
          select: { componentKey: true, label: true },
          orderBy: { order: "asc" },
        },
      },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),
    prisma.student.findMany({
      where: { projectId, classId: exam.classId, status: "ACTIVE", deletedAt: null },
      include: {
        house: { select: { name: true } },
        subjects: { select: { subjectId: true, type: true } },
      },
      orderBy: { roll: "asc" },
    }),
    prisma.examRoutine.findMany({
      where: { projectId, examId },
      orderBy: { createdAt: "asc" },
    }),
    exam.category === "MODEL_TEST"
      ? prisma.examStudent.findMany({
          where: { projectId, examId },
          select: { studentId: true },
        })
      : Promise.resolve([]),
  ]);

  // A model test is sat by the students chosen for it.
  const enrolledIds = new Set(enrolled.map((row) => row.studentId));
  const roster =
    exam.category === "MODEL_TEST" && enrolledIds.size > 0
      ? classStudents.filter((student) => enrolledIds.has(student.id))
      : classStudents;

  return {
    exam: {
      id: exam.id,
      name: exam.name,
      sheetName: exam.resultSheetName || exam.name,
      code: exam.code,
      category: exam.category,
      classId: exam.classId,
      className: exam.class.name,
      startDate: exam.startDate,
      endDate: exam.endDate,
    },
    students: roster.map((student) => ({
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      houseId: student.houseId,
      houseName: student.house.name,
      group: student.group,
      gender: student.gender,
      religion: student.religion,
      photoUrl: student.photoUrl,
      subjects: student.subjects.map((row) => ({
        subjectId: row.subjectId,
        type: row.type,
      })),
    })),
    subjects: subjects.map((row) => ({
      subjectId: row.subjectId,
      name: row.subject.name,
      code: row.subject.code,
      components: row.components.map((component) =>
        componentLabel(component.componentKey, component.label),
      ),
    })),
    routines: routines.map((row) => ({
      id: row.id,
      subjectId: row.subjectId,
      houseId: row.houseId,
      examDate: row.examDate,
      startTime: row.startTime,
      endTime: row.endTime,
      roomNo: row.roomNo,
      gender: row.gender,
      religion: row.religion,
      rollRange: row.rollRange,
    })),
  };
}

export type ClassSheetStudent = SheetStudent & {
  /** The subjects the student sits, with what is printed for them. */
  subjectList: Array<{ name: string; code: string | null }>;
};

/**
 * The students of a class with the subjects each of them sits. Those follow
 * the class's subject assignments for the student's group; a student with a
 * subject list of their own sits that list instead.
 */
export async function loadClassSheetStudents(
  projectId: string,
  classId: string,
): Promise<ClassSheetStudent[]> {
  const scope = await currentClassScope(projectId);
  if (!isClassAllowed(scope, classId)) return [];

  const [students, assignments, everySubject] = await Promise.all([
    prisma.student.findMany({
      where: { projectId, classId, status: "ACTIVE", deletedAt: null },
      include: {
        house: { select: { name: true } },
        subjects: {
          select: {
            subjectId: true,
            type: true,
            subject: { select: { name: true, code: true } },
          },
        },
      },
      orderBy: { roll: "asc" },
    }),
    prisma.subjectAssignment.findMany({
      where: { projectId, classId },
      include: {
        subject: {
          select: {
            name: true,
            code: true,
            classId: true,
            status: true,
            deletedAt: true,
            numericalOrder: true,
          },
        },
      },
    }),
    prisma.subject.findMany({
      where: { projectId, classId, deletedAt: null, status: true },
      select: { name: true, code: true },
      orderBy: { numericalOrder: "asc" },
    }),
  ]);

  const offered = assignments
    .filter((assignment) => {
      const subject = assignment.subject;
      return subject && !subject.deletedAt && subject.status && subject.classId === classId;
    })
    .map((assignment) => ({
      group: assignment.group,
      name: assignment.subject!.name,
      code: assignment.subject!.code,
      order: assignment.subject!.numericalOrder,
    }))
    .sort((a, b) => a.order - b.order);

  return students.map((student) => {
    const offeredList =
      offered.length > 0
        ? offered
            .filter((row) => !row.group || row.group === "COMMON" || row.group === student.group)
            .map(({ name, code }) => ({ name, code }))
        : everySubject;
    return {
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      houseId: student.houseId,
      houseName: student.house.name,
      group: student.group,
      gender: student.gender,
      religion: student.religion,
      photoUrl: student.photoUrl,
      subjects: student.subjects.map((row) => ({
        subjectId: row.subjectId,
        type: row.type,
      })),
      subjectList:
        student.subjects.length > 0
          ? student.subjects.map((row) => ({
              name: row.subject.name,
              code: row.subject.code,
            }))
          : offeredList,
    };
  });
}

export type AdmitCardSettings = {
  showHeader: boolean;
  showAddress: boolean;
  showPhoto: boolean;
  enableDownload: boolean;
  pageSize: "A4" | "Letter" | "Legal";
  /** A CSS length, e.g. "10mm" or "0.5in". */
  margin: string;
};

const ADMIT_KEYS = [
  "admitCard.showHeader",
  "admitCard.showAddress",
  "admitCard.showPhoto",
  "admitCard.enableDownload",
  "admitCard.pageSize",
  "admitCard.margin",
];

/** How admit cards look and whether students may download them. */
export async function loadAdmitCardSettings(
  projectId: string,
): Promise<AdmitCardSettings> {
  const settings = await getTenantSettings(projectId, ADMIT_KEYS);
  const size = settingText(settings, "admitCard.pageSize", "A4");
  return {
    showHeader: settingBool(settings, "admitCard.showHeader", true),
    showAddress: settingBool(settings, "admitCard.showAddress", true),
    showPhoto: settingBool(settings, "admitCard.showPhoto", true),
    enableDownload: settingBool(settings, "admitCard.enableDownload", true),
    pageSize: size === "Letter" || size === "Legal" ? size : "A4",
    margin: settingText(settings, "admitCard.margin", "10mm"),
  };
}

/** Paper heights that match the page sizes offered for admit cards. */
export const PAGE_HEIGHTS: Record<AdmitCardSettings["pageSize"], string> = {
  A4: "297mm",
  Letter: "279.4mm",
  Legal: "355.6mm",
};

/**
 * Why a student may not download their own admit card, or null when they may.
 * Office staff print any card; students only when the office allows it and
 * the student is active and clear of dues.
 */
export async function admitDownloadBlockReason(
  projectId: string,
  student: { id: string; status: string },
): Promise<string | null> {
  const settings = await loadAdmitCardSettings(projectId);
  if (!settings.enableDownload) {
    return "Admit card download is currently disabled by the administration.";
  }
  if (student.status === "TC") {
    return "A transfer certificate has been issued for this student. Please contact the office.";
  }
  if (student.status !== "ACTIVE") {
    return "This account is not active. Please contact the administration.";
  }
  const account = await prisma.studentFeeAccount.findUnique({
    where: { studentId: student.id },
    select: { isLocked: true, balance: true },
  });
  if (account?.isLocked) {
    return "Admit card download is locked for this student. Please contact the administration.";
  }
  const balance = Number(account?.balance ?? 0);
  if (balance > 0) {
    return `There is a due balance of ৳${balance.toFixed(2)}. Please clear the dues to download the admit card.`;
  }
  return null;
}

/** Scheme and host of the request in hand, for links that leave the page. */
export async function requestOrigin(): Promise<string> {
  const header = await headers();
  const host =
    header.get("x-forwarded-host") ?? header.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = header.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host.split(",")[0].trim()}`;
}

/** Reads the shared document filters from a page query. */
export function documentFilters(query: {
  houseId?: string;
  group?: string;
  gender?: string;
  religion?: string;
  startRoll?: string;
  endRoll?: string;
}) {
  const roll = (value?: string) => {
    const number = Number(value);
    return value && Number.isInteger(number) && number > 0 ? number : null;
  };
  const choice = <T extends string>(value: string | undefined, allowed: readonly T[]): T | null =>
    value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
  return {
    houseId: query.houseId || null,
    group: choice(query.group, ["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"] as const),
    gender: choice(query.gender, ["MALE", "FEMALE"] as const) as Gender | null,
    religion: choice(query.religion, [
      "ISLAM",
      "HINDUISM",
      "CHRISTIANITY",
      "BUDDHISM",
      "OTHERS",
    ] as const) as Religion | null,
    startRoll: roll(query.startRoll),
    endRoll: roll(query.endRoll),
  };
}

/** Keeps the document filters in a link or a form target. */
export function documentQuery(
  query: Record<string, string | number | null | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value != null && value !== "") params.set(key, String(value));
  }
  return params.toString();
}
