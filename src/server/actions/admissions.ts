"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { saveProfilePhoto } from "@/lib/storage";
import { assertQuota } from "@/lib/quota";
import { ensurePortalAccount } from "@/lib/accounts";
import { applicantRoll, rollTakenMessage } from "@/lib/admissions";
import {
  parseFormFields,
  readFormConfig,
} from "@/lib/admissions";
import {
  ActionError,
  auditTenant,
  bool,
  dateOnly,
  decimal,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

export async function saveAdmissionForm(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const id = optionalText(formData, "id");
    if (id) await requireActionPermission(session, "Admissions", "edit");
    else await requireActionPermission(session, "Admissions", "add");

    const name = text(formData, "name");
    const fields = parseFormFields(text(formData, "fields"));
    if (!name) return { error: "Form name is required." };
    if (fields.length === 0) return { error: "Add at least one field." };

    if (id) {
      await prisma.admissionForm.updateMany({
        where: { id, projectId: session.projectId },
        data: { name, config: { fields } },
      });
      await auditTenant(session, "UPDATE", "AdmissionForm", id, { name });
    } else {
      const created = await prisma.admissionForm.create({
        data: { projectId: session.projectId, name, config: { fields } },
      });
      await auditTenant(session, "CREATE", "AdmissionForm", created.id, { name });
    }
    revalidatePath(`/t/${session.projectSlug}/admissions/forms`);
    return { success: "Form saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteAdmissionForm(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "delete");
    const id = text(formData, "id");
    await prisma.admissionForm.updateMany({
      where: { id, projectId: session.projectId },
      data: { deletedAt: new Date() },
    });
    await auditTenant(session, "DELETE", "AdmissionForm", id);
    revalidatePath(`/t/${session.projectSlug}/admissions/forms`);
    return { success: "Form removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveCampaign(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const id = optionalText(formData, "id");
    if (id) await requireActionPermission(session, "Admissions", "edit");
    else await requireActionPermission(session, "Admissions", "add");

    const name = text(formData, "name");
    const classId = text(formData, "classId");
    const fee = decimal(formData, "fee", 0);
    if (!name) return { error: "Campaign name is required." };
    if (!classId) return { error: "Choose a class." };
    if (!Number.isFinite(fee) || fee < 0) return { error: "Fee cannot be negative." };

    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!cls) return { error: "Class not found." };

    const data = {
      name,
      classId,
      fee,
      description: optionalText(formData, "description"),
      startDate: dateOnly(formData, "startDate"),
      endDate: dateOnly(formData, "endDate"),
      isPublished: bool(formData, "isPublished"),
      requiresValidation: bool(formData, "requiresValidation"),
      formId: optionalText(formData, "formId"),
    };

    if (id) {
      await prisma.admissionCampaign.updateMany({
        where: { id, projectId: session.projectId },
        data,
      });
      await auditTenant(session, "UPDATE", "AdmissionCampaign", id, { name });
    } else {
      const created = await prisma.admissionCampaign.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "AdmissionCampaign", created.id, { name });
    }
    revalidatePath(`/t/${session.projectSlug}/admissions`);
    revalidatePath(`/t/${session.projectSlug}/portal/admission`);
    return { success: "Campaign saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function toggleCampaignPublish(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const id = text(formData, "id");
    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      select: { id: true, isPublished: true, name: true },
    });
    if (!campaign) return { error: "Campaign not found." };
    await prisma.admissionCampaign.update({
      where: { id },
      data: { isPublished: !campaign.isPublished },
    });
    await auditTenant(session, "PUBLISH", "AdmissionCampaign", id, {
      published: !campaign.isPublished,
    });
    revalidatePath(`/t/${session.projectSlug}/admissions`);
    revalidatePath(`/t/${session.projectSlug}/portal/admission`);
    return {
      success: campaign.isPublished
        ? "Campaign hidden from applicants."
        : "Campaign published.",
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteCampaign(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "delete");
    const id = text(formData, "id");
    await prisma.admissionCampaign.updateMany({
      where: { id, projectId: session.projectId },
      data: { deletedAt: new Date(), isPublished: false },
    });
    await auditTenant(session, "DELETE", "AdmissionCampaign", id);
    revalidatePath(`/t/${session.projectSlug}/admissions`);
    return { success: "Campaign deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

async function nextStudentCode(projectId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.student.count({ where: { projectId } });
  for (let offset = 1; offset < 10000; offset += 1) {
    const code = `${year}${String(count + offset).padStart(4, "0")}`;
    const exists = await prisma.student.findFirst({
      where: { projectId, code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `${year}${Date.now()}`;
}

/** Creates an applicant from a public application (no session required). */
export async function submitApplication(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const projectId = text(formData, "projectId");
    const campaignId = text(formData, "campaignId");
    if (!projectId || !campaignId) return { error: "Campaign not found." };

    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id: campaignId, projectId, deletedAt: null, isPublished: true },
      include: {
        form: true,
        project: { select: { slug: true } },
        class: { select: { name: true } },
      },
    });
    if (!campaign) return { error: "This campaign is not open." };

    const now = new Date();
    if (campaign.startDate && now < campaign.startDate) {
      return { error: "Applications have not opened yet." };
    }
    if (campaign.endDate && now > new Date(campaign.endDate.getTime() + 86_400_000)) {
      return { error: "Applications for this campaign have closed." };
    }

    const name = text(formData, "name");
    const mobile = text(formData, "mobile");
    if (!name) return { error: "Name is required." };
    if (!/^\+?[0-9\s-]{6,}$/.test(mobile)) return { error: "Enter a valid mobile number." };

    const fields = readFormConfig(campaign.form?.config);
    const answers: Record<string, string> = {};
    for (const field of fields) {
      const value = text(formData, `field_${field.key}`);
      if (field.required && !value) {
        return { error: `"${field.label}" is required.` };
      }
      answers[field.key] = value;
    }

    // A campaign may ask for a class roll; it must be free in that class.
    if (campaign.requiresValidation) {
      const roll = applicantRoll(answers);
      if (roll) {
        const taken = await prisma.student.findFirst({
          where: { projectId, classId: campaign.classId, roll, deletedAt: null },
          select: { id: true },
        });
        if (taken) {
          return { error: rollTakenMessage(roll, campaign.class.name) };
        }
      }
    }

    const photoUrl = await saveProfilePhoto(
      formData.get("photo"),
      projectId,
      "students",
      `applicant-${Date.now()}`,
    );

    const created = await prisma.admissionApplicant.create({
      data: {
        projectId,
        campaignId,
        name,
        mobile,
        guardianMobile: optionalText(formData, "guardianMobile"),
        email: optionalText(formData, "email"),
        photoUrl,
        className: campaign.classId,
        form: { answers, submittedAt: new Date().toISOString() },
      },
    });

    return {
      success: `Application received. Your reference is ${created.id.slice(-8).toUpperCase()}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Office-side manual applicant entry. */
export async function saveApplicant(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "add");
    const campaignId = text(formData, "campaignId");
    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id: campaignId, projectId: session.projectId, deletedAt: null },
    });
    if (!campaign) return { error: "Campaign not found." };
    const name = text(formData, "name");
    const mobile = text(formData, "mobile");
    if (!name || !mobile) return { error: "Name and mobile are required." };

    const created = await prisma.admissionApplicant.create({
      data: {
        projectId: session.projectId,
        campaignId,
        name,
        mobile,
        guardianMobile: optionalText(formData, "guardianMobile"),
        email: optionalText(formData, "email"),
        className: campaign.classId,
      },
    });
    await auditTenant(session, "CREATE", "AdmissionApplicant", created.id, {
      campaignId,
      name,
    });
    revalidatePath(`/t/${session.projectSlug}/admissions/${campaignId}`);
    return { success: "Applicant added." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function confirmAdmissionPayment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const id = text(formData, "id");
    const txnId = text(formData, "txnId");
    const amount = decimal(formData, "amount");
    if (!txnId) return { error: "Enter the transaction ID." };
    if (!Number.isFinite(amount) || amount < 0) {
      return { error: "Amount cannot be negative." };
    }

    const applicant = await prisma.admissionApplicant.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      include: { campaign: { select: { fee: true } } },
    });
    if (!applicant) return { error: "Applicant not found." };
    if (["PAID", "SYNCED"].includes(applicant.status)) {
      return { error: "Payment was already recorded for this applicant." };
    }
    const expected = Number(applicant.campaign.fee);
    if (expected > 0 && amount + 0.001 < expected) {
      return {
        error: `Payment is below the campaign fee (${expected.toFixed(2)}).`,
      };
    }

    await prisma.admissionApplicant.update({
      where: { id },
      data: { status: "PAID", txnId, amountPaid: amount },
    });
    await auditTenant(session, "PAY", "AdmissionApplicant", id, { txnId, amount });
    revalidatePath(`/t/${session.projectSlug}/admissions/${applicant.campaignId}`);
    return { success: "Payment recorded." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Moves a paid applicant into the main student table. */
export async function syncApplicant(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const id = text(formData, "id");
    const applicant = await prisma.admissionApplicant.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      include: {
        campaign: { include: { class: { include: { houses: true } } } },
      },
    });
    if (!applicant) return { error: "Applicant not found." };
    if (applicant.status === "SYNCED") return { error: "Already synced." };
    if (applicant.status !== "PAID") {
      return { error: "Record the payment before syncing." };
    }

    await assertQuota(session.projectId, "students");

    const house = applicant.campaign.class.houses.find((row) => row.deletedAt === null);
    if (!house) {
      return {
        error: "This class has no section. Create a section before syncing.",
      };
    }

    const lastRoll = await prisma.student.aggregate({
      where: { projectId: session.projectId, classId: applicant.campaign.classId },
      _max: { roll: true },
    });
    const roll = (lastRoll._max.roll ?? 0) + 1;
    const code = await nextStudentCode(session.projectId);

    const created = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          projectId: session.projectId,
          code,
          roll,
          classId: applicant.campaign.classId,
          houseId: house.id,
          name: applicant.name,
          guardianMobile: applicant.guardianMobile,
          studentMobile: applicant.mobile,
          photoUrl: applicant.photoUrl,
        },
      });
      await tx.studentFeeAccount.create({
        data: { projectId: session.projectId, studentId: student.id },
      });
      await tx.admissionApplicant.update({
        where: { id },
        data: {
          status: "SYNCED",
          syncedStudentId: student.id,
          roll,
          studentCode: code,
        },
      });
      return student;
    });

    // The enrolled student gets a portal account like any other student.
    const account = await ensurePortalAccount(session.projectId, {
      id: created.id,
      name: applicant.name,
      code,
      mobile: applicant.guardianMobile ?? applicant.mobile,
      role: "STUDENT",
    });

    await auditTenant(session, "SYNC", "AdmissionApplicant", id, {
      studentId: created.id,
      code,
      roll,
    });
    revalidatePath(`/t/${session.projectSlug}/admissions/${applicant.campaignId}`);
    revalidatePath(`/t/${session.projectSlug}/students`);
    return {
      success: `${applicant.name} enrolled as ${code} (roll ${roll}).${
        account.ok
          ? ` Portal login ${account.username} / ${
              account.created ? "guardian mobile" : "existing password"
            }.`
          : ` No portal account (${account.reason}).`
      }`,
    };
  } catch (error) {
    if (error instanceof ActionError) return { error: error.message };
    return { error: errorMessage(error) };
  }
}
