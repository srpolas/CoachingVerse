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

/**
 * Students and teachers apply from their portal; office staff apply here.
 * Applicant details come from the signed-in account, never from the form.
 */
export async function applyLeave(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    if (session.role !== "STUDENT" && session.role !== "TEACHER") {
      await requireActionPermission(session, "Leaves", "add");
    }
    const startDate = dateOnly(formData, "startDate");
    const endDate = dateOnly(formData, "endDate");
    const reason = text(formData, "reason");

    if (!startDate || !endDate) {
      return { error: "Start and end dates are required." };
    }
    if (endDate < startDate) {
      return { error: "The end date cannot be before the start date." };
    }
    if (!reason) return { error: "Please describe the reason for leave." };

    const user = await prisma.user.findFirst({
      where: { id: session.sub, projectId: session.projectId },
      select: { teacherId: true, studentId: true },
    });
    if (!user) return { error: "Account not found." };

    const created = await prisma.leaveApplication.create({
      data: {
        projectId: session.projectId,
        userId: session.sub,
        teacherId: user.teacherId ?? null,
        studentId: user.studentId ?? null,
        startDate,
        endDate,
        reason,
      },
    });
    await auditTenant(session, "CREATE", "LeaveApplication", created.id, {
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
    });
    revalidatePath(`/t/${session.projectSlug}/leaves`);
    revalidatePath(`/t/${session.projectSlug}/my/leaves`);
    return { success: "Leave application submitted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function reviewLeave(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Leaves", "edit");
    const id = text(formData, "id");
    const status = text(formData, "status");
    const reviewNote = optionalText(formData, "reviewNote");

    if (!["APPROVED", "REJECTED"].includes(status)) {
      return { error: "Select approve or reject." };
    }
    const existing = await prisma.leaveApplication.findFirst({
      where: { id, projectId: session.projectId },
    });
    if (!existing) return { error: "Application not found." };
    if (existing.status !== "PENDING") {
      return { error: "This application has already been reviewed." };
    }
    if (existing.userId === session.sub) {
      return { error: "You cannot review your own application." };
    }

    await prisma.leaveApplication.update({
      where: { id },
      data: {
        status: status as "APPROVED" | "REJECTED",
        reviewedBy: session.sub,
        reviewedAt: new Date(),
        reviewNote,
      },
    });
    await auditTenant(session, "REVIEW", "LeaveApplication", id, { status });
    revalidatePath(`/t/${session.projectSlug}/leaves`);
    revalidatePath(`/t/${session.projectSlug}/my/leaves`);
    return { success: `Leave ${status === "APPROVED" ? "approved" : "rejected"}.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Plain-form wrapper used by the inline approve / reject buttons. */
export async function reviewLeaveForm(formData: FormData): Promise<void> {
  await reviewLeave(null, formData);
}
