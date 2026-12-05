"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { assertQuota } from "@/lib/quota";
import { ensurePortalAccount } from "@/lib/accounts";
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
      smsApiUrl: optionalText(formData, "smsApiUrl"),
      smsApiKey: optionalText(formData, "smsApiKey"),
      smsSenderId: optionalText(formData, "smsSenderId"),
      attendanceApiUrl: optionalText(formData, "attendanceApiUrl"),
      attendanceApiKey: optionalText(formData, "attendanceApiKey"),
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

/**
 * Brings a soft-deleted master record back. Each entity type is checked against
 * its own module permission so a restore cannot be used to widen access.
 */
export async function restoreRecord(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const entity = text(formData, "entity");
    const id = text(formData, "id");
    const where = { id, projectId: session.projectId };

    switch (entity) {
      case "Student":
        await requireActionPermission(session, "Students", "edit");
        await prisma.student.updateMany({
          where,
          data: { deletedAt: null },
        });
        break;
      case "Teacher":
        await requireActionPermission(session, "Teachers", "edit");
        await prisma.teacher.updateMany({
          where,
          data: { deletedAt: null, status: true },
        });
        break;
      case "Staff":
        await requireActionPermission(session, "Staffs", "edit");
        await prisma.staff.updateMany({
          where,
          data: { deletedAt: null, status: true },
        });
        break;
      case "CommitteeMember":
        await requireActionPermission(session, "Committee", "edit");
        await prisma.committeeMember.updateMany({
          where,
          data: { deletedAt: null, status: true },
        });
        break;
      case "Class":
        await requireActionPermission(session, "Classes", "edit");
        await prisma.class.updateMany({
          where,
          data: { deletedAt: null, status: true },
        });
        break;
      case "Subject":
        await requireActionPermission(session, "Subjects", "edit");
        await prisma.subject.updateMany({
          where,
          data: { deletedAt: null, status: true },
        });
        break;
      default:
        return { error: "Unknown record type." };
    }

    await auditTenant(session, "RESTORE", entity, id);
    revalidatePath(`/t/${session.projectSlug}/settings/deleted`);
    revalidatePath(`/t/${session.projectSlug}/students`);
    return { success: "Record restored." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Clears the tenant's own sign-in history (platform audit is unaffected). */
export async function clearAccessLogs(
  _prev: FormState,
  _formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Settings", "edit");
    await prisma.userAccessLog.deleteMany({
      where: { projectId: session.projectId },
    });
    await auditTenant(session, "CLEAR", "UserAccessLog", null);
    revalidatePath(`/t/${session.projectSlug}/settings/access-logs`);
    return { success: "Access logs cleared." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Creates or rotates the partner API key; shown once to the administrator. */
export async function generatePartnerApiKey(): Promise<void> {
  const session = await requireActionSession();
  await requireActionPermission(session, "Settings", "edit");
  const key = `cv_${Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("hex")}`;
  await prisma.projectSetting.upsert({
    where: { projectId: session.projectId },
    create: { projectId: session.projectId, orgName: "CoachingVerse", partnerApiKey: key },
    update: { partnerApiKey: key },
  });
  await auditTenant(session, "GENERATE", "PartnerApiKey", session.projectId);
  revalidatePath(`/t/${session.projectSlug}/settings`);
}

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

/**
 * Imports students from a CSV with headers: name, code, roll, class, section,
 * guardianName, guardianMobile, mobile. Existing codes are skipped; rows that
 * cannot be mapped to a class/section are reported, not silently dropped.
 */
export async function importStudentsCsv(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Students", "add");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "Choose a CSV file." };
    }

    const rows = parseCsv(await file.text());
    if (rows.length < 2) return { error: "The file has no data rows." };
    const headers = rows[0].map((header) => header.trim().toLowerCase());
    const column = (name: string) => headers.indexOf(name);
    const at = (row: string[], name: string) => {
      const index = column(name);
      return index >= 0 ? (row[index] ?? "").trim() : "";
    };

    await assertQuota(session.projectId, "students");

    let created = 0;
    let skipped = 0;
    const problems: string[] = [];

    for (const row of rows.slice(1)) {
      const name = at(row, "name");
      const code = at(row, "code");
      if (!name || !code) {
        skipped += 1;
        problems.push("Row missing name or code.");
        continue;
      }
      const existing = await prisma.student.findFirst({
        where: { projectId: session.projectId, code },
        select: { id: true },
      });
      if (existing) {
        skipped += 1;
        continue;
      }

      const className = at(row, "class");
      const sectionName = at(row, "section");
      const cls = className
        ? await prisma.class.findFirst({
            where: { projectId: session.projectId, name: className, deletedAt: null },
            include: { houses: { where: { deletedAt: null } } },
          })
        : null;
      if (!cls || cls.houses.length === 0) {
        skipped += 1;
        problems.push(`${code}: class "${className || "—"}" not found or has no section.`);
        continue;
      }
      const house =
        (sectionName
          ? cls.houses.find((item) => item.name.toLowerCase() === sectionName.toLowerCase())
          : undefined) ?? cls.houses[0];

      const rollValue = Number(at(row, "roll"));
      const roll =
        Number.isInteger(rollValue) && rollValue > 0
          ? rollValue
          : (await prisma.student.count({ where: { projectId: session.projectId, classId: cls.id } })) + 1;

      const student = await prisma.student.create({
        data: {
          projectId: session.projectId,
          code,
          roll,
          classId: cls.id,
          houseId: house.id,
          name,
          guardianName: at(row, "guardianName") || null,
          guardianMobile: at(row, "guardianMobile") || null,
          studentMobile: at(row, "mobile") || null,
        },
      });
      await prisma.studentFeeAccount.create({
        data: { projectId: session.projectId, studentId: student.id },
      });
      await ensurePortalAccount(session.projectId, {
        id: student.id,
        name,
        code,
        mobile: at(row, "guardianMobile") || at(row, "mobile"),
        role: "STUDENT",
      });
      created += 1;
    }

    await auditTenant(session, "IMPORT", "Student", null, { created, skipped });
    revalidatePath(`/t/${session.projectSlug}/students`);
    return {
      success: `Imported ${created} student(s), skipped ${skipped}.${
        problems.length ? ` First issue: ${problems[0]}` : ""
      }`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
