"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { saveBrandingImage } from "@/lib/storage";
import {
  decimal,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
  ActionError,
  auditTenant,
} from "./tenant-shared";

export async function saveOrgSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Settings", "edit");
    const orgName = text(formData, "orgName");
    if (!orgName) return { error: "Organization name is required." };

    const collegiatePct = decimal(formData, "collegiatePct", 75);
    const nonCollegiatePct = decimal(formData, "nonCollegiatePct", 60);
    if (collegiatePct < 0 || collegiatePct > 100) {
      return { error: "Collegiate percentage must be between 0 and 100." };
    }
    if (nonCollegiatePct < 0 || nonCollegiatePct > 100) {
      return { error: "Non-collegiate percentage must be between 0 and 100." };
    }
    if (nonCollegiatePct > collegiatePct) {
      return { error: "Non-collegiate threshold cannot exceed collegiate threshold." };
    }

    const [logoUrl, headerUrl, signatureUrl, sealUrl] = await Promise.all([
      saveBrandingImage(formData.get("logo"), session.projectId, "logo"),
      saveBrandingImage(formData.get("header"), session.projectId, "header"),
      saveBrandingImage(formData.get("signature"), session.projectId, "signature"),
      saveBrandingImage(formData.get("seal"), session.projectId, "seal"),
    ]);

    const data = {
      orgName,
      eiin: optionalText(formData, "eiin"),
      address: optionalText(formData, "address"),
      phone: optionalText(formData, "phone"),
      email: optionalText(formData, "email"),
      website: optionalText(formData, "website"),
      principalName: optionalText(formData, "principalName"),
      convenerName: optionalText(formData, "convenerName"),
      collegiatePct,
      nonCollegiatePct,
      ...(logoUrl ? { logoUrl } : {}),
      ...(headerUrl ? { headerUrl } : {}),
      ...(signatureUrl ? { signatureUrl } : {}),
      ...(sealUrl ? { sealUrl } : {}),
    };

    await prisma.projectSetting.upsert({
      where: { projectId: session.projectId },
      create: { projectId: session.projectId, ...data },
      update: data,
    });
    await auditTenant(session, "UPDATE", "ProjectSetting", session.projectId, {
      orgName,
    });
    revalidatePath(`/t/${session.projectSlug}/settings`);
    return { success: "Settings saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function requestQuotaIncrease(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    if (!["ADMIN", "PRINCIPAL"].includes(session.role)) {
      throw new ActionError("Only admins and principals can request quota increases.");
    }
    const type = text(formData, "type");
    const requestedLimit = int(formData, "requestedLimit");
    const reason = text(formData, "reason");

    if (!["STUDENTS", "TEACHERS"].includes(type)) {
      return { error: "Choose students or teachers." };
    }
    if (!Number.isInteger(requestedLimit) || requestedLimit <= 0) {
      return { error: "Requested limit must be a positive whole number." };
    }
    if (reason.length < 5) {
      return { error: "Add a short reason (at least 5 characters)." };
    }

    const subscription = await prisma.subscription.findFirst({
      where: { projectId: session.projectId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    });
    if (!subscription) {
      return { error: "No active subscription found." };
    }
    const currentLimit =
      type === "STUDENTS" ? subscription.studentQuota : subscription.teacherQuota;
    if (requestedLimit <= currentLimit) {
      return {
        error: `Requested limit must be greater than the current limit (${currentLimit}).`,
      };
    }

    const duplicate = await prisma.quotaRequest.findFirst({
      where: {
        projectId: session.projectId,
        type: type as "STUDENTS" | "TEACHERS",
        status: "PENDING",
      },
    });
    if (duplicate) {
      return { error: "A pending request for this quota already exists." };
    }

    const request = await prisma.quotaRequest.create({
      data: {
        projectId: session.projectId,
        type: type as "STUDENTS" | "TEACHERS",
        currentLimit,
        requestedLimit,
        reason,
      },
    });
    await auditTenant(session, "CREATE", "QuotaRequest", request.id, {
      type,
      currentLimit,
      requestedLimit,
    });
    revalidatePath(`/t/${session.projectSlug}/settings/billing`);
    return {
      success: "Request submitted. The platform SuperAdmin will review it.",
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
