"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

/**
 * Saves the options of one settings form. The form lists the keys it owns in a
 * hidden `keys` field and its switches in `boolKeys`; text inputs are named
 * `setting.<key>` and switches `bool.<key>`, so an unticked box saves as false.
 */
export async function saveTenantSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Settings", "edit");

    const readKeys = (field: string) =>
      text(formData, field)
        .split(",")
        .map((key) => key.trim())
        .filter((key) => /^[a-z0-9]+(\.[a-zA-Z0-9_-]+)+$/.test(key));
    const boolKeys = new Set(readKeys("boolKeys"));
    const keys = [...new Set([...readKeys("keys"), ...boolKeys])];
    if (keys.length === 0 || keys.length > 200) {
      return { error: "There is nothing to save on this form." };
    }
    const returnPath = text(formData, "returnPath");
    if (!/^\/[a-zA-Z0-9\-/]*$/.test(returnPath)) {
      return { error: "This form cannot be saved from here." };
    }

    await prisma.$transaction(
      keys.map((key) => {
        const value = boolKeys.has(key)
          ? formData.get(`bool.${key}`) === "on"
            ? "true"
            : "false"
          : String(formData.get(`setting.${key}`) ?? "").trim();
        return prisma.tenantSetting.upsert({
          where: { projectId_key: { projectId: session.projectId, key } },
          create: { projectId: session.projectId, key, value },
          update: { value },
        });
      }),
    );

    const section = optionalText(formData, "section") ?? keys[0].split(".")[0];
    await auditTenant(session, "UPDATE", "TenantSetting", section, {
      keys: keys.length,
    });
    revalidatePath(`/t/${session.projectSlug}${returnPath}`);
    return { success: "Settings saved." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the settings.",
    };
  }
}
