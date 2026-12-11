"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { deliverMessage, mergeTags } from "@/lib/messaging/provider";
import {
  auditTenant,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";
import { calendarDateInput } from "@/lib/utils";

export async function saveTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const id = optionalText(formData, "id");
    if (id) await requireActionPermission(session, "Messaging", "edit");
    else await requireActionPermission(session, "Messaging", "add");

    const name = text(formData, "name");
    const body = text(formData, "body");
    const channel = text(formData, "channel") === "WHATSAPP" ? "WHATSAPP" : "SMS";
    if (!name) return { error: "Template name is required." };
    if (!body) return { error: "Write the template body." };

    if (id) {
      await prisma.messageTemplate.updateMany({
        where: { id, projectId: session.projectId },
        data: { name, body, channel },
      });
      await auditTenant(session, "UPDATE", "MessageTemplate", id, { name });
    } else {
      const created = await prisma.messageTemplate.create({
        data: { projectId: session.projectId, name, body, channel },
      });
      await auditTenant(session, "CREATE", "MessageTemplate", created.id, { name });
    }
    revalidatePath(`/t/${session.projectSlug}/messaging/templates`);
    return { success: "Template saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Messaging", "delete");
    const id = text(formData, "id");
    await prisma.messageTemplate.updateMany({
      where: { id, projectId: session.projectId },
      data: { deletedAt: new Date() },
    });
    await auditTenant(session, "DELETE", "MessageTemplate", id);
    revalidatePath(`/t/${session.projectSlug}/messaging/templates`);
    return { success: "Template removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

type Recipient = {
  phone: string | null;
  context: Record<string, string | number | null>;
};

/**
 * Sends one message to an audience (students, teachers or staff). Every
 * attempt is logged with its gateway outcome; recipients without a phone
 * number are counted as failed, never silently skipped.
 */
export async function sendMessages(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Messaging", "add");
    const channel = text(formData, "channel") === "WHATSAPP" ? "WHATSAPP" : "SMS";
    const audience = text(formData, "audience");
    const body = text(formData, "body");
    const classId = optionalText(formData, "classId");
    const houseId = optionalText(formData, "houseId");

    if (!body) return { error: "Write a message." };
    if (!["STUDENT", "TEACHER", "STAFF"].includes(audience)) {
      return { error: "Choose an audience." };
    }

    const setting = await prisma.projectSetting.findUnique({
      where: { projectId: session.projectId },
    });
    const config = {
      url: process.env.SMS_API_URL ?? setting?.smsApiUrl,
      key: process.env.SMS_API_KEY ?? setting?.smsApiKey,
      sender: process.env.SMS_SENDER_ID ?? setting?.smsSenderId,
    };

    const today = calendarDateInput();
    let recipients: Recipient[] = [];

    if (audience === "STUDENT") {
      const students = await prisma.student.findMany({
        where: {
          projectId: session.projectId,
          status: "ACTIVE",
          deletedAt: null,
          ...(classId ? { classId } : {}),
          ...(houseId ? { houseId } : {}),
        },
        include: {
          class: { select: { name: true } },
          house: { select: { name: true } },
          feeAccount: { select: { balance: true } },
        },
        take: 500,
      });
      recipients = students.map((student) => ({
        phone: student.guardianMobile ?? student.studentMobile,
        context: {
          StudentName: student.name,
          StudentCode: student.code,
          Roll: student.roll,
          ClassName: student.class.name,
          SectionName: student.house?.name ?? "",
          Balance: Number(student.feeAccount?.balance ?? 0).toFixed(2),
          Date: today,
        },
      }));
    } else if (audience === "TEACHER") {
      const teachers = await prisma.teacher.findMany({
        where: { projectId: session.projectId, deletedAt: null },
        take: 500,
      });
      recipients = teachers.map((teacher) => ({
        phone: teacher.mobile,
        context: { TeacherName: teacher.name, TeacherCode: teacher.code, Date: today },
      }));
    } else {
      const staff = await prisma.staff.findMany({
        where: { projectId: session.projectId, deletedAt: null },
        take: 500,
      });
      recipients = staff.map((member) => ({
        phone: member.mobile,
        context: { StaffName: member.name, StaffCode: member.code, Date: today },
      }));
    }

    let sent = 0;
    let failed = 0;
    for (const recipient of recipients) {
      if (!recipient.phone) {
        failed += 1;
        continue;
      }
      const merged = mergeTags(body, recipient.context);
      const result = await deliverMessage(channel, recipient.phone, merged, config);
      await prisma.messageLog.create({
        data: {
          projectId: session.projectId,
          channel,
          recipient: recipient.phone,
          body: merged,
          status: result.ok ? "SENT" : "FAILED",
          reference: result.reference,
          error: result.error,
          sentById: session.sub,
        },
      });
      if (result.ok) sent += 1;
      else failed += 1;
    }

    await auditTenant(session, "SEND", "MessageLog", null, {
      audience,
      channel,
      sent,
      failed,
    });
    revalidatePath(`/t/${session.projectSlug}/messaging`);
    return {
      success: `Sent ${sent} message(s). ${failed} failed — see the log for reasons.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Texts each student's guardian the result of one exam: GPA, marks and
 * position. A student is messaged once per exam, so the button can be pressed
 * again after more results are entered.
 */
export async function sendResultMessages(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Messaging", "add");
    const examId = text(formData, "examId");
    if (!examId) return { error: "Choose an exam." };
    const exam = await prisma.exam.findFirst({
      where: { id: examId, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true, resultSheetName: true, classId: true },
    });
    if (!exam) return { error: "Exam not found." };

    const setting = await prisma.projectSetting.findUnique({
      where: { projectId: session.projectId },
    });
    const config = {
      url: process.env.SMS_API_URL ?? setting?.smsApiUrl,
      key: process.env.SMS_API_KEY ?? setting?.smsApiKey,
      sender: process.env.SMS_SENDER_ID ?? setting?.smsSenderId,
    };
    if (!config.url || !config.key) {
      return { error: "SMS gateway is not configured in Settings." };
    }

    const { getExamResults } = await import("@/lib/results");
    const results = await getExamResults(session.projectId, exam.id);
    if (!results) return { error: "Exam not found." };
    const candidates = results.rows.filter((row) => row.attended && !row.incomplete);
    if (candidates.length === 0) {
      return { error: "No complete result to send yet." };
    }

    const templateId = optionalText(formData, "templateId");
    const template = templateId
      ? await prisma.messageTemplate.findFirst({
          where: { id: templateId, projectId: session.projectId, deletedAt: null },
          select: { body: true },
        })
      : null;
    const category = `RESULT:${exam.id}`;
    const already = await prisma.messageLog.findMany({
      where: {
        projectId: session.projectId,
        category,
        studentId: { in: candidates.map((row) => row.id) },
      },
      select: { studentId: true },
    });
    const sentTo = new Set(already.map((row) => row.studentId));
    const pending = candidates.filter((row) => !sentTo.has(row.id));
    if (pending.length === 0) {
      return { success: `Every result of ${exam.name} was already sent.` };
    }

    const mobiles = await prisma.student.findMany({
      where: { projectId: session.projectId, id: { in: pending.map((row) => row.id) } },
      select: { id: true, studentMobile: true, guardianMobile: true },
    });
    const phoneOf = new Map(
      mobiles.map((row) => [row.id, row.guardianMobile ?? row.studentMobile]),
    );
    const orgName = setting?.orgName ?? session.projectSlug;

    let sent = 0;
    let failed = 0;
    let skipped = 0;
    for (const row of pending) {
      const phone = phoneOf.get(row.id);
      if (!phone) {
        skipped += 1;
        continue;
      }
      const context = {
        StudentName: row.name,
        StudentCode: row.code,
        ClassName: results.exam.className,
        ExamName: exam.resultSheetName || exam.name,
        GPA: row.gpa.toFixed(2),
        TotalMark: row.totalMarks,
        Position: row.positionInGroup,
        Result: row.status,
        OrgName: orgName,
      };
      const body = template
        ? mergeTags(template.body, context)
        : `${row.name} (${row.code}) scored GPA ${row.gpa.toFixed(2)} in ${exam.resultSheetName || exam.name}, ${results.exam.className}. Result: ${row.status}, position ${row.positionInGroup}. - ${orgName}`;
      const result = await deliverMessage("SMS", phone, body, config);
      await prisma.messageLog.create({
        data: {
          projectId: session.projectId,
          channel: "SMS",
          recipient: phone,
          recipientName: row.name,
          studentId: row.id,
          category,
          templateId: templateId ?? null,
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
    await auditTenant(session, "SEND_RESULTS", "MessageLog", exam.id, {
      sent,
      failed,
      skipped,
    });
    revalidatePath(`/t/${session.projectSlug}/messaging`);
    return {
      success: `Sent ${sent} result message(s)${failed > 0 ? `, ${failed} failed` : ""}${
        skipped > 0 ? `, ${skipped} had no number on file` : ""
      }.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
