"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { classScopeProblem, userClassScope } from "@/lib/class-scope";
import { deliverMessage } from "@/lib/messaging/provider";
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
    const denied = await classScopeProblem(session, classId);
    if (denied) return { error: denied };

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
    if (classId) {
      const denied = await classScopeProblem(session, classId);
      if (denied) return { error: denied };
    }
    const scope = classId ? null : await userClassScope(session);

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

    type Punch = { code?: string; status?: string; time?: string };
    const payload = (await response.json()) as
      | { punches?: Punch[] }
      | Punch[];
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
        ...(classId ? { classId } : scope ? { classId: { in: scope } } : {}),
      },
      select: { id: true, code: true, houseId: true, classId: true },
    });
    const byCode = new Map(students.map((student) => [student.code, student]));

    // The day's clock: an arrival after the late time counts as late, one
    // after the absent time as absent.
    const classIds = [...new Set(students.map((student) => student.classId))];
    const schedules = await prisma.timeSchedule.findMany({
      where: { projectId: session.projectId, classId: { in: classIds } },
    });
    const scheduleFor = (classId_: string, houseId: string | null) =>
      schedules.find((row) => row.classId === classId_ && row.houseId === houseId) ??
      schedules.find((row) => row.classId === classId_ && !row.houseId) ??
      null;
    const statusAt = (
      schedule: Awaited<ReturnType<typeof prisma.timeSchedule.findMany>>[number] | null,
      inTime: string,
    ): Status => {
      if (schedule?.absentTime && inTime > schedule.absentTime) return "ABSENT";
      const lateFrom = schedule?.lateCountTime ?? schedule?.lateTime;
      if (lateFrom && inTime > lateFrom) return "LATE";
      return "PRESENT";
    };

    // One record per student from all their punches: the first is the arrival
    // and the last the departure, however many times the machine was tapped.
    const byStudent = new Map<string, { inTime?: string; outTime?: string; status?: string }>();
    for (const punch of punches) {
      const student = byCode.get(String(punch.code ?? ""));
      if (!student) continue;
      const entry = byStudent.get(student.id) ?? {};
      if (punch.time) {
        if (!entry.inTime || punch.time < entry.inTime) entry.inTime = punch.time;
        if (!entry.outTime || punch.time > entry.outTime) entry.outTime = punch.time;
      }
      entry.status = punch.status ?? entry.status;
      byStudent.set(student.id, entry);
    }

    let marked = 0;
    await prisma.$transaction(async (tx) => {
      for (const [studentId, entry] of byStudent) {
        const student = students.find((row) => row.id === studentId);
        if (!student) continue;
        const schedule = scheduleFor(student.classId, student.houseId);
        const status = entry.inTime
          ? statusAt(schedule, entry.inTime)
          : STATUSES.includes(entry.status as Status)
            ? (entry.status as Status)
            : "PRESENT";
        await tx.attendance.deleteMany({
          where: {
            projectId: session.projectId,
            studentId,
            date,
            subjectId: null,
          },
        });
        await tx.attendance.create({
          data: {
            projectId: session.projectId,
            studentId,
            classId: student.classId,
            houseId: student.houseId,
            date,
            status,
            inTime: entry.inTime ?? null,
            outTime: entry.outTime ?? null,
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

/**
 * Saves the timing of a class or section: when the day starts and ends, when
 * a student counts as late or absent, and whether they may leave early.
 * One row per class and section.
 */
export async function saveTimeSchedule(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const classId = text(formData, "classId");
    const houseId = optionalText(formData, "houseId");
    if (!classId) return { error: "Select a class." };
    const denied = await classScopeProblem(session, classId);
    if (denied) return { error: denied };
    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!cls) return { error: "Class not found." };
    if (houseId) {
      const house = await prisma.house.findFirst({
        where: { id: houseId, projectId: session.projectId, classId },
        select: { id: true },
      });
      if (!house) return { error: "Section not found in this class." };
    }
    const clock = (key: string, fallback?: string) => {
      const raw = text(formData, key);
      if (!raw) return fallback ?? null;
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : fallback ?? null;
    };
    const absentPct = Number(text(formData, "absentPercentage"));
    const data = {
      inTime: clock("inTime", "09:00") ?? "09:00",
      outTime: clock("outTime", "16:00") ?? "16:00",
      lateCountTime: clock("lateCountTime"),
      lateTime: clock("lateTime"),
      absentTime: clock("absentTime"),
      exitStartTime: clock("exitStartTime"),
      allowEarlyLeave: formData.get("allowEarlyLeave") === "on",
      serviceCsv: text(formData, "serviceCsv") || "3",
      absentPercentage:
        Number.isFinite(absentPct) && absentPct >= 0 && absentPct <= 100
          ? absentPct
          : null,
    };
    const existing = await prisma.timeSchedule.findFirst({
      where: { projectId: session.projectId, classId, houseId },
      select: { id: true },
    });
    if (existing) {
      await prisma.timeSchedule.update({ where: { id: existing.id }, data });
    } else {
      await prisma.timeSchedule.create({
        data: { projectId: session.projectId, classId, houseId, ...data },
      });
    }
    await auditTenant(session, "SAVE", "TimeSchedule", existing?.id ?? classId, {
      classId,
      houseId,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance/schedules`);
    return { success: "Timing saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteTimeSchedule(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "delete");
    const id = text(formData, "id");
    const schedule = await prisma.timeSchedule.findFirst({
      where: { id, projectId: session.projectId },
      select: { id: true, classId: true },
    });
    if (!schedule) return { error: "Timing not found." };
    const denied = await classScopeProblem(session, schedule.classId);
    if (denied) return { error: denied };
    await prisma.timeSchedule.delete({ where: { id } });
    await auditTenant(session, "DELETE", "TimeSchedule", id);
    revalidatePath(`/t/${session.projectSlug}/attendance/schedules`);
    return { success: "Timing removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Takes attendance for one subject period: the same sheet as the daily one,
 * but kept apart by subject and period so a class can have several periods a
 * day. A teacher's own account is recorded as the teacher of the period.
 */
export async function saveSubjectAttendance(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const classId = text(formData, "classId");
    const subjectId = text(formData, "subjectId");
    const date = dateOnly(formData, "date");
    const period = Number(text(formData, "period")) || null;
    if (!classId || !subjectId || !date) {
      return { error: "Class, subject and date are required." };
    }
    const denied = await classScopeProblem(session, classId);
    if (denied) return { error: denied };
    const subject = await prisma.subject.findFirst({
      where: {
        id: subjectId,
        projectId: session.projectId,
        classId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!subject) return { error: "The subject does not belong to the class." };

    let rows: StudentRow[];
    try {
      rows = JSON.parse(text(formData, "rows"));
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
    const houses = new Map(students.map((student) => [student.id, student.houseId]));
    const submitted = rows.filter((row) => houses.has(row.studentId));
    const teacher = await prisma.user.findFirst({
      where: { id: session.sub, projectId: session.projectId },
      select: { teacherId: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.attendance.deleteMany({
        where: {
          projectId: session.projectId,
          classId,
          subjectId,
          date,
          period,
          studentId: { in: submitted.map((row) => row.studentId) },
        },
      });
      await tx.attendance.createMany({
        data: submitted.map((row) => ({
          projectId: session.projectId,
          studentId: row.studentId,
          classId,
          houseId: houses.get(row.studentId) ?? null,
          subjectId,
          period,
          teacherId: teacher?.teacherId ?? null,
          date,
          status: row.status as Status,
        })),
      });
    });
    await auditTenant(session, "SAVE_SUBJECT_ATTENDANCE", "Attendance", classId, {
      subjectId,
      period,
      date: date.toISOString().slice(0, 10),
      count: submitted.length,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance/subjects`);
    revalidatePath(`/t/${session.projectSlug}/attendance`);
    return { success: `Attendance saved for ${submitted.length} students.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Sends a message to the guardian of every student who was absent on a day,
 * once per student per day. A student already texted for that date is
 * skipped, so the button can be pressed again safely.
 */
export async function sendAbsentSms(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Attendance", "edit");
    const date = dateOnly(formData, "date");
    const classId = optionalText(formData, "classId");
    if (!date) return { error: "Choose a date." };
    if (classId) {
      const denied = await classScopeProblem(session, classId);
      if (denied) return { error: denied };
    }
    const scope = classId ? null : await userClassScope(session);

    const setting = await prisma.projectSetting.findUnique({
      where: { projectId: session.projectId },
    });
    const orgName = setting?.orgName ?? session.projectSlug;
    const config = {
      url: process.env.SMS_API_URL ?? setting?.smsApiUrl,
      key: process.env.SMS_API_KEY ?? setting?.smsApiKey,
      sender: process.env.SMS_SENDER_ID ?? setting?.smsSenderId,
    };
    if (!config.url || !config.key) {
      return { error: "SMS gateway is not configured in Settings." };
    }

    const absent = await prisma.attendance.findMany({
      where: {
        projectId: session.projectId,
        date,
        status: "ABSENT",
        student: {
          deletedAt: null,
          ...(classId ? { classId } : scope ? { classId: { in: scope } } : {}),
        },
      },
      select: {
        studentId: true,
        student: {
          select: {
            name: true,
            code: true,
            roll: true,
            guardianMobile: true,
            studentMobile: true,
            class: { select: { name: true } },
          },
        },
      },
    });
    if (absent.length === 0) return { error: "Nobody was marked absent that day." };

    // One message per student per day, however often the button is pressed.
    const dayEnd = new Date(date.getTime() + 86_400_000);
    const alreadySent = await prisma.messageLog.findMany({
      where: {
        projectId: session.projectId,
        category: "ABSENT",
        studentId: { in: absent.map((row) => row.studentId) },
        createdAt: { gte: date, lt: dayEnd },
      },
      select: { studentId: true },
    });
    const sentTo = new Set(alreadySent.map((row) => row.studentId));
    const pending = absent.filter(
      (row) =>
        !sentTo.has(row.studentId) &&
        (row.student.guardianMobile || row.student.studentMobile),
    );
    if (pending.length === 0) {
      return {
        success: `Nothing to send: ${absent.length} absence(s) were already texted or have no number on file.`,
      };
    }

    const stamp = date.toISOString().slice(0, 10);
    let sent = 0;
    let failed = 0;
    for (const row of pending) {
      const phone = row.student.guardianMobile ?? row.student.studentMobile ?? "";
      const body = `Dear guardian, ${row.student.name} (ID ${row.student.code}, Roll ${row.student.roll}, ${row.student.class.name}) was ABSENT on ${stamp}. - ${orgName}`;
      const result = await deliverMessage("SMS", phone, body, config);
      await prisma.messageLog.create({
        data: {
          projectId: session.projectId,
          channel: "SMS",
          recipient: phone,
          recipientName: row.student.name,
          studentId: row.studentId,
          category: "ABSENT",
          body,
          status: result.ok ? "SENT" : "FAILED",
          reference: result.reference,
          error: result.error,
          sentById: session.sub,
        },
      });
      if (result.ok) sent += 1;
      else failed += 1;
    }
    await auditTenant(session, "SEND_ABSENT_SMS", "Attendance", classId, {
      date: stamp,
      sent,
      failed,
      skipped: absent.length - pending.length,
    });
    revalidatePath(`/t/${session.projectSlug}/attendance`);
    return {
      success: `Sent ${sent} absence message(s)${failed > 0 ? `, ${failed} failed` : ""}. ${absent.length - pending.length} were skipped.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}