"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { saveBrandingImage } from "@/lib/storage";
import {
  auditTenant,
  bool,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

const TARGETS = ["STUDENT", "TEACHER", "STAFF"] as const;
const CARD_STATUSES = ["PENDING", "SENT_TO_PRINT", "PRINTED", "DELIVERED"];

export async function saveCardTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const id = optionalText(formData, "id");
    if (id) await requireActionPermission(session, "IdCards", "edit");
    else await requireActionPermission(session, "IdCards", "add");

    const name = text(formData, "name");
    const targetType = text(formData, "targetType") as (typeof TARGETS)[number];
    if (!name) return { error: "Template name is required." };
    if (!TARGETS.includes(targetType)) return { error: "Choose a card type." };

    const backgroundUrl = await saveBrandingImage(
      formData.get("background"),
      session.projectId,
      `idcard-${Date.now()}`,
    );
    const isDefault = bool(formData, "isDefault");
    const layout = {
      accentColor: optionalText(formData, "accentColor") ?? "#4f46e5",
      showPhoto: bool(formData, "showPhoto"),
    };

    if (id) {
      if (isDefault) {
        await prisma.idCardTemplate.updateMany({
          where: { projectId: session.projectId, targetType, id: { not: id } },
          data: { isDefault: false },
        });
      }
      await prisma.idCardTemplate.updateMany({
        where: { id, projectId: session.projectId },
        data: {
          name,
          targetType,
          layout,
          isDefault,
          ...(backgroundUrl ? { backgroundUrl } : {}),
        },
      });
      await auditTenant(session, "UPDATE", "IdCardTemplate", id, { name });
    } else {
      if (isDefault) {
        await prisma.idCardTemplate.updateMany({
          where: { projectId: session.projectId, targetType },
          data: { isDefault: false },
        });
      }
      const created = await prisma.idCardTemplate.create({
        data: {
          projectId: session.projectId,
          name,
          targetType,
          backgroundUrl,
          layout,
          isDefault,
        },
      });
      await auditTenant(session, "CREATE", "IdCardTemplate", created.id, { name });
    }

    revalidatePath(`/t/${session.projectSlug}/id-cards/templates`);
    revalidatePath(`/t/${session.projectSlug}/id-cards`);
    return { success: "Card template saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function setDefaultCardTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "IdCards", "edit");
    const id = text(formData, "id");
    const template = await prisma.idCardTemplate.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
    });
    if (!template) return { error: "Template not found." };

    await prisma.$transaction([
      prisma.idCardTemplate.updateMany({
        where: { projectId: session.projectId, targetType: template.targetType },
        data: { isDefault: false },
      }),
      prisma.idCardTemplate.update({
        where: { id },
        data: { isDefault: true },
      }),
    ]);
    await auditTenant(session, "SET_DEFAULT", "IdCardTemplate", id);
    revalidatePath(`/t/${session.projectSlug}/id-cards/templates`);
    return { success: "Default template updated." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteCardTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "IdCards", "delete");
    const id = text(formData, "id");
    await prisma.idCardTemplate.updateMany({
      where: { id, projectId: session.projectId },
      data: { deletedAt: new Date(), isDefault: false },
    });
    await auditTenant(session, "DELETE", "IdCardTemplate", id);
    revalidatePath(`/t/${session.projectSlug}/id-cards/templates`);
    return { success: "Template removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Moves a person's card through Pending → Sent to print → Printed → Delivered. */
export async function updateCardStatus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "IdCards", "edit");
    const targetType = text(formData, "targetType");
    const personId = text(formData, "personId");
    const status = text(formData, "status");

    if (!TARGETS.includes(targetType as (typeof TARGETS)[number])) {
      return { error: "Invalid card type." };
    }
    if (!CARD_STATUSES.includes(status)) return { error: "Invalid card status." };

    const where = { id: personId, projectId: session.projectId };
    const data = { idCardStatus: status };
    const increment = status === "PRINTED" ? { idCardPrintCount: { increment: 1 } } : {};

    if (targetType === "STUDENT") {
      await prisma.student.updateMany({ where, data: { ...data, ...increment } });
    } else if (targetType === "TEACHER") {
      await prisma.teacher.updateMany({ where, data: { ...data, ...increment } });
    } else {
      await prisma.staff.updateMany({ where, data: { ...data, ...increment } });
    }

    await auditTenant(session, "CARD_STATUS", targetType, personId, { status });
    revalidatePath(`/t/${session.projectSlug}/id-cards`);
    return { success: "Card status updated." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Copies an ID card template under a new name. */
export async function cloneCardTemplate(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "IdCards", "add");
    const id = text(formData, "id");
    const name = text(formData, "name");
    if (!id || !name) return { error: "Choose a template and give the copy a name." };
    const source = await prisma.idCardTemplate.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
    });
    if (!source) return { error: "Template not found." };
    await prisma.idCardTemplate.create({
      data: {
        projectId: session.projectId,
        name,
        targetType: source.targetType,
        backgroundUrl: source.backgroundUrl,
        layout: source.layout ?? undefined,
        isDefault: false,
      },
    });
    await auditTenant(session, "CLONE", "IdCardTemplate", id, { name });
    revalidatePath(`/t/${session.projectSlug}/id-cards/templates`);
    return { success: `Copied the template as “${name}”.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
