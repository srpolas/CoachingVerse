"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  dateOnly,
  errorMessage,
  optionalText,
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
    // Only replace the students that were actually submitted. Deleting the whole
    // class would wipe other sections when the sheet is filtered by section.
    const submittedIds = rows
      .filter((row) => houseMap.has(row.studentId))
      .map((row) => row.studentId);

    await prisma.$transaction(async (tx) => {
      await tx.attendance.deleteMany({
        where: {
          projectId: session.projectId,
          classId,
          date,
          subjectId: null,
          studentId: { in: submittedIds },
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

/**
 * Pulls biometric punches for one date from the tenant's attendance machine API
 * and writes student attendance. The adapter contract is documented in the
 * settings page: POST { date, classId } → { punches: [{ code, status }] }.
 */
export async function syncMachineAttendance(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const date = dateOnly(formData, "date");
    const classId = optionalText(formData, "classId");
    if (!date) return { error: "Choose a date." };

    const setting = await prisma.projectSetting.findUnique({
      where: { projectId: session.projectId },
    });
    const url = process.env.ATTENDANCE_API_URL ?? setting?.attendanceApiUrl;
    const key = process.env.ATTENDANCE_API_KEY ?? setting?.attendanceApiKey;
    if (!url) {
      return { error: "Attendance machine API is not configured in Settings." };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key ?? ""}`,
      },
      body: JSON.stringify({
        date: date.toISOString().slice(0, 10),
        ...(classId ? { classId } : {}),
      }),
    });
    if (!response.ok) {
      return { error: `Attendance API returned HTTP ${response.status}.` };
    }

    const payload = (await response.json()) as
      | { punches?: Array<{ code?: string; status?: string }> }
      | Array<{ code?: string; status?: string }>;
    const punches = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.punches)
        ? payload.punches
        : [];
    const codes = punches.map((punch) => String(punch.code ?? "")).filter(Boolean);
    if (codes.length === 0) {
      return { error: "The machine returned no punches for this date." };
    }

    const students = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        code: { in: codes },
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      select: { id: true, code: true, houseId: true, classId: true },
    });
    const byCode = new Map(students.map((student) => [student.code, student]));

    let marked = 0;
    await prisma.$transaction(async (tx) => {
      for (const punch of punches) {
        const student = byCode.get(String(punch.code ?? ""));
        if (!student) continue;
        const status = STATUSES.includes(punch.status as Status)
          ? (punch.status as Status)
          : "PRESENT";
        await tx.attendance.deleteMany({
          where: {
            projectId: session.projectId,
            studentId: student.id,
            date,
            subjectId: null,
          },
        });
        await tx.attendance.create({
          data: {
            projectId: session.projectId,
            studentId: student.id,
            classId: student.classId,
            houseId: student.houseId,
            date,
            status,
          },
        });
        marked += 1;
      }
    });

    await auditTenant(session, "SYNC_MACHINE", "Attendance", classId, {
      date: date.toISOString().slice(0, 10),
      marked,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance`);
    revalidatePath(`/t/${session.projectSlug}/attendance/digital`);
    return { success: `Marked ${marked} student(s) from the machine.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveStaffAttendance(  _prev: FormState,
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
