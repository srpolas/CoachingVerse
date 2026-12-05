"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  dateOnly,
  errorMessage,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

type StudentRow = { studentId: string; status: string };

const STATUSES = ["PRESENT", "ABSENT", "LATE", "LEAVE"] as const;
type Status = (typeof STATUSES)[number];

export async function saveDigitalAttendance(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const classId = text(formData, "classId");
    const date = dateOnly(formData, "date");
    const raw = text(formData, "rows");
    if (!classId || !date) return { error: "Class and date are required." };

    let rows: StudentRow[];
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the attendance sheet." };
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return { error: "No students to save." };
    }
    if (!rows.every((row) => STATUSES.includes(row.status as Status))) {
      return { error: "Invalid attendance status." };
    }

    const students = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId,
        deletedAt: null,
        id: { in: rows.map((row) => row.studentId) },
      },
      select: { id: true, houseId: true },
    });
    const houseMap = new Map(students.map((student) => [student.id, student.houseId]));

    await prisma.$transaction(async (tx) => {
      await tx.attendance.deleteMany({
        where: {
          projectId: session.projectId,
          classId,
          date,
          subjectId: null,
        },
      });
      await tx.attendance.createMany({
        data: rows
          .filter((row) => houseMap.has(row.studentId))
          .map((row) => ({
            projectId: session.projectId,
            studentId: row.studentId,
            classId,
            houseId: houseMap.get(row.studentId) ?? null,
            date,
            status: row.status as Status,
          })),
      });
    });

    await auditTenant(session, "SAVE_ATTENDANCE", "Attendance", classId, {
      date: date.toISOString().slice(0, 10),
      count: rows.length,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance`);
    revalidatePath(`/t/${session.projectSlug}/attendance/digital`);
    return { success: `Attendance saved for ${rows.length} students.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveTeacherAttendance(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const date = dateOnly(formData, "date");
    const raw = text(formData, "rows");
    if (!date) return { error: "Date is required." };

    let rows: Array<{ id: string; status: string }>;
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the attendance sheet." };
    }
    if (!rows.every((row) => STATUSES.includes(row.status as Status))) {
      return { error: "Invalid attendance status." };
    }

    const teachers = await prisma.teacher.findMany({
      where: {
        projectId: session.projectId,
        deletedAt: null,
        id: { in: rows.map((row) => row.id) },
      },
      select: { id: true },
    });
    const valid = new Set(teachers.map((teacher) => teacher.id));

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (!valid.has(row.id)) continue;
        await tx.teacherAttendance.upsert({
          where: {
            projectId_teacherId_date: {
              projectId: session.projectId,
              teacherId: row.id,
              date,
            },
          },
          create: {
            projectId: session.projectId,
            teacherId: row.id,
            date,
            status: row.status as Status,
          },
          update: { status: row.status as Status },
        });
      }
    });
    await auditTenant(session, "SAVE_ATTENDANCE", "TeacherAttendance", null, {
      date: date.toISOString().slice(0, 10),
      count: rows.length,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance/teachers`);
    return { success: "Teacher attendance saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveStaffAttendance(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const date = dateOnly(formData, "date");
    const raw = text(formData, "rows");
    if (!date) return { error: "Date is required." };

    let rows: Array<{ id: string; status: string }>;
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the attendance sheet." };
    }
    if (!rows.every((row) => STATUSES.includes(row.status as Status))) {
      return { error: "Invalid attendance status." };
    }

    const staff = await prisma.staff.findMany({
      where: {
        projectId: session.projectId,
        deletedAt: null,
        id: { in: rows.map((row) => row.id) },
      },
      select: { id: true },
    });
    const valid = new Set(staff.map((member) => member.id));

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (!valid.has(row.id)) continue;
        await tx.staffAttendance.upsert({
          where: {
            projectId_staffId_date: {
              projectId: session.projectId,
              staffId: row.id,
              date,
            },
          },
          create: {
            projectId: session.projectId,
            staffId: row.id,
            date,
            status: row.status as Status,
          },
          update: { status: row.status as Status },
        });
      }
    });
    await auditTenant(session, "SAVE_ATTENDANCE", "StaffAttendance", null, {
      date: date.toISOString().slice(0, 10),
      count: rows.length,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance/staff`);
    return { success: "Staff attendance saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
