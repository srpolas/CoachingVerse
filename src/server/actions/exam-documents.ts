"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma, type Gender, type Religion } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeRollRange } from "@/lib/exam-rooms";
import { filterStudents } from "@/lib/exam-sheets";
import {
  documentFilters,
  documentQuery,
  loadExamDocuments,
} from "@/lib/exam-documents";
import { parseCalendarDate } from "@/lib/utils";
import {
  auditTenant,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const GENDERS: Gender[] = ["MALE", "FEMALE"];
const RELIGIONS: Religion[] = ["ISLAM", "HINDUISM", "CHRISTIANITY", "BUDDHISM", "OTHERS"];

function revalidate(slug: string, ...paths: string[]) {
  for (const path of paths) revalidatePath(`/t/${slug}/${path}`);
}

async function ownedExam(examId: string, projectId: string, select?: Prisma.ExamSelect) {
  if (!examId) return null;
  return prisma.exam.findFirst({
    where: { id: examId, projectId, deletedAt: null },
    select: select ?? { id: true, classId: true, code: true },
  });
}

/** Reads the shared document filters out of a form. */
function formFilters(formData: FormData) {
  const value = (key: string) => optionalText(formData, key) ?? undefined;
  return documentFilters({
    houseId: value("houseId"),
    group: value("group"),
    gender: value("gender"),
    religion: value("religion"),
    startRoll: value("startRoll"),
    endRoll: value("endRoll"),
  });
}

/**
 * Saves the exam dates of every subject of an exam in one go. Each row of the
 * grid is one subject; a row left empty removes the date.
 */
export async function saveRoutineGrid(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ExamRoutines", "edit");
    const exam = await ownedExam(text(formData, "examId"), session.projectId);
    if (!exam) return { error: "Exam not found." };
    const examId = exam.id;

    const examSubjects = await prisma.examSubject.findMany({
      where: { projectId: session.projectId, examId },
      select: { subjectId: true, subject: { select: { name: true } } },
    });
    const rows = examSubjects.map((examSubject) => ({
      ...examSubject,
      date: optionalText(formData, `date.${examSubject.subjectId}`),
      startTime: optionalText(formData, `start.${examSubject.subjectId}`),
      endTime: optionalText(formData, `end.${examSubject.subjectId}`),
      roomNo: optionalText(formData, `room.${examSubject.subjectId}`),
    }));

    for (const row of rows) {
      const badTime = [row.startTime, row.endTime].find(
        (time) => time && !CLOCK.test(time),
      );
      if (badTime) {
        return { error: `The time "${badTime}" for ${row.subject.name} is not a valid clock time.` };
      }
      if (!row.date && (row.startTime || row.endTime || row.roomNo)) {
        return { error: `Enter a date for ${row.subject.name}, or clear its time and room.` };
      }
      if (row.startTime && row.endTime && row.startTime > row.endTime) {
        return { error: `The end time for ${row.subject.name} is before its start.` };
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        // The grid edits the arrangement for the whole class; a section's own
        // arrangement is left alone.
        const wholeClass = await tx.examRoutine.findMany({
          where: { projectId: session.projectId, examId, subjectId: row.subjectId, houseId: null },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        const [primary, ...duplicates] = wholeClass;
        if (!row.date) {
          if (wholeClass.length > 0) {
            await tx.examRoutine.deleteMany({
              where: { id: { in: wholeClass.map((routine) => routine.id) } },
            });
          }
          continue;
        }
        const data = {
          examDate: parseCalendarDate(row.date),
          startTime: row.startTime,
          endTime: row.endTime,
          roomNo: row.roomNo,
        };
        if (primary) {
          await tx.examRoutine.update({ where: { id: primary.id }, data });
        } else {
          await tx.examRoutine.create({
            data: { projectId: session.projectId, examId, subjectId: row.subjectId, ...data },
          });
        }
        if (duplicates.length > 0) {
          await tx.examRoutine.deleteMany({
            where: { id: { in: duplicates.map((routine) => routine.id) } },
          });
        }
      }
    });

    await auditTenant(session, "UPDATE", "ExamRoutine", examId, {
      subjects: rows.filter((row) => row.date).length,
    });
    revalidate(session.projectSlug, "routines", "routines/print", "admit-cards", "admit-cards/print", "admit-cards/tokens", "exam-sheets/attendance");
    return { success: "Exam dates saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Adds one room allocation: who (section, gender, religion, rolls) sits in which room. */
export async function saveRoomAllocation(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ExamRoutines", "add");
    const exam = await ownedExam(text(formData, "examId"), session.projectId);
    if (!exam) return { error: "Exam not found." };

    const rollRange = normalizeRollRange(text(formData, "rollRange"));
    const roomNo = text(formData, "roomNo");
    if (!rollRange || !roomNo) {
      return { error: "Give the roll range (such as 1-30) and the room." };
    }
    const houseId = optionalText(formData, "houseId");
    if (houseId) {
      const house = await prisma.house.findFirst({
        where: { id: houseId, projectId: session.projectId, classId: exam.classId },
        select: { id: true },
      });
      if (!house) return { error: "Section not found in this class." };
    }
    const gender = optionalText(formData, "gender");
    const religion = optionalText(formData, "religion");

    const created = await prisma.examRoutine.create({
      data: {
        projectId: session.projectId,
        examId: exam.id,
        houseId,
        gender: gender && GENDERS.includes(gender as Gender) ? (gender as Gender) : null,
        religion:
          religion && RELIGIONS.includes(religion as Religion)
            ? (religion as Religion)
            : null,
        rollRange,
        roomNo,
      },
    });
    await auditTenant(session, "CREATE", "ExamRoutine", created.id, {
      examId: exam.id,
      roomNo,
      rollRange,
    });
    revalidate(session.projectSlug, "routines", "admit-cards", "admit-cards/print", "admit-cards/tokens");
    return { success: `Room ${roomNo} allocated.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Opens the admit cards of an exam for printing. Office printing is recorded
 * against each card, so the list shows which have been printed.
 */
export async function openAdmitCardPrint(formData: FormData): Promise<void> {
  const session = await requireActionSession();
  await requireActionPermission(session, "AdmitCards", "view");
  const examId = text(formData, "examId");
  const exam = await ownedExam(examId, session.projectId);
  if (!exam) redirect(`/t/${session.projectSlug}/admit-cards`);

  const data = await loadExamDocuments(session.projectId, exam.id);
  const students = data
    ? filterStudents(data.students, formFilters(formData))
    : [];

  if (students.length > 0) {
    const now = new Date();
    await prisma.$transaction(
      students.map((student) =>
        prisma.admitCard.upsert({
          where: {
            projectId_examId_studentId: {
              projectId: session.projectId,
              examId: exam.id,
              studentId: student.id,
            },
          },
          create: {
            projectId: session.projectId,
            examId: exam.id,
            studentId: student.id,
            cardNumber: `${exam.code}-${String(student.roll).padStart(3, "0")}`,
            printed: true,
            printedAt: now,
          },
          update: { printed: true, printedAt: now },
        }),
      ),
    );
    await auditTenant(session, "PRINT", "AdmitCard", exam.id, { cards: students.length });
    revalidatePath(`/t/${session.projectSlug}/admit-cards`);
  }

  const query = documentQuery({
    examId: exam.id,
    ...formFilters(formData),
    layout: optionalText(formData, "layout") ?? "",
    auto: optionalText(formData, "auto") ?? "",
  });
  redirect(`/t/${session.projectSlug}/admit-cards/print?${query}`);
}
