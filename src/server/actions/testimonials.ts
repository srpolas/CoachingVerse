"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

/** Board / public exam details printed on a testimonial. */
export async function savePublicExam(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Testimonials", "edit");
    const studentId = text(formData, "studentId");
    const student = await prisma.student.findFirst({
      where: { id: studentId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!student) return { error: "Student not found." };

    const exam = {
      publicExamName: optionalText(formData, "publicExamName"),
      publicExamGroup: optionalText(formData, "publicExamGroup"),
      publicExamRoll: optionalText(formData, "publicExamRoll"),
      publicExamRegistration: optionalText(formData, "publicExamRegistration"),
      publicExamSession: optionalText(formData, "publicExamSession"),
      publicExamPassingYear: optionalText(formData, "publicExamPassingYear"),
      publicExamGpa: optionalText(formData, "publicExamGpa"),
    };

    await prisma.student.updateMany({
      where: { id: studentId, projectId: session.projectId },
      data: exam,
    });
    await auditTenant(session, "UPDATE", "StudentPublicExam", studentId, exam);
    revalidatePath(`/t/${session.projectSlug}/testimonials`);
    return { success: "Public exam details saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function markTestimonialIssued(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Testimonials", "edit");
    const studentId = text(formData, "studentId");
    const issued = text(formData, "issued") === "true";
    const serial = optionalText(formData, "serial");

    const student = await prisma.student.findFirst({
      where: { id: studentId, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!student) return { error: "Student not found." };

    await prisma.student.update({
      where: { id: studentId },
      data: issued
        ? {
            testimonialIssued: true,
            testimonialSerial:
              serial ?? `T${String(Date.now()).slice(-6)}`,
            testimonialDate: new Date(),
          }
        : {
            testimonialIssued: false,
            testimonialSerial: null,
            testimonialDate: null,
          },
    });
    await auditTenant(session, issued ? "ISSUE" : "REVOKE", "Testimonial", studentId, {
      name: student.name,
    });
    revalidatePath(`/t/${session.projectSlug}/testimonials`);
    return {
      success: issued ? "Testimonial marked as issued." : "Issued mark cleared.",
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
