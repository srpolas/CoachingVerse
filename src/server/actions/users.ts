"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { hashPassword, passwordProblem } from "@/lib/passwords";
import { permissionRows } from "@/lib/permissions";
import { backfillPortalAccounts } from "@/lib/accounts";
import {
  auditTenant,
  bool,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  tenantOwns,
  text,
  type FormState,
} from "./tenant-shared";

const ROLES = [
  "ADMIN",
  "PRINCIPAL",
  "TEACHER",
  "STUDENT",
  "EXAM_COMMITTEE",
  "LIBRARIAN",
  "OFFICE_CLERK",
] as const;

export async function saveUser(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const email = text(formData, "email").toLowerCase();
    const role = text(formData, "role");
    const password = String(formData.get("password") ?? "");
    const status = bool(formData, "status");
    const teacherId = optionalText(formData, "teacherId");
    const studentId = optionalText(formData, "studentId");
    const classIds = [...new Set(formData.getAll("classIds").map(String).filter(Boolean))];

    if (!name) return { error: "Name is required." };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return { error: "Enter a valid email address." };
    }
    if (!ROLES.includes(role as (typeof ROLES)[number])) {
      return { error: "Select a valid role." };
    }
    // A linked profile must belong to the caller's institution.
    if (teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: teacherId, projectId: session.projectId, deletedAt: null },
        select: { id: true },
      });
      if (!teacher) return { error: "Select a teacher of this institution." };
    }
    if (studentId) {
      const student = await prisma.student.findFirst({
        where: { id: studentId, projectId: session.projectId, deletedAt: null },
        select: { id: true },
      });
      if (!student) return { error: "Select a student of this institution." };
    }
    // An optional class scope: the account only sees these classes where the
    // screens filter by class (marks, attendance sheets, reports).
    if (classIds.length > 0) {
      const found = await prisma.class.count({
        where: { projectId: session.projectId, deletedAt: null, id: { in: classIds } },
      });
      if (found !== classIds.length) {
        return { error: "Choose classes of this institution." };
      }
    }
    const allowedClassIds =
      classIds.length > 0 ? (classIds as unknown as Prisma.InputJsonValue) : Prisma.DbNull;

    if (id) {
      await requireActionPermission(session, "UserManagement", "edit");
      if (!(await tenantOwns(prisma.user, id, session.projectId))) {
        return { error: "User not found." };
      }
      const data: Record<string, unknown> = {
        name,
        email,
        role,
        status,
        teacherId,
        studentId,
        allowedClassIds,
      };
      if (password) {
        const problem = passwordProblem(password);
        if (problem) return { error: problem };
        data.passwordHash = await hashPassword(password);
      }
      await prisma.user.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "User", id, { email, role });
    } else {
      const problem = passwordProblem(password);
      if (problem) return { error: problem };
      const created = await prisma.user.create({
        data: {
          projectId: session.projectId,
          name,
          email,
          role: role as (typeof ROLES)[number],
          status,
          teacherId,
          studentId,
          allowedClassIds,
          passwordHash: await hashPassword(password),
        },
      });
      await prisma.rolePermission.createMany({
        data: permissionRows(session.projectId, [role as (typeof ROLES)[number]]),
        skipDuplicates: true,
      });
      await auditTenant(session, "CREATE", "User", created.id, { email, role });
    }
    revalidatePath(`/t/${session.projectSlug}/users`);
    return { success: "User saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function disableUser(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "delete");
    const id = text(formData, "id");
    if (id === session.sub) {
      return { error: "You cannot disable your own account." };
    }
    if (!(await tenantOwns(prisma.user, id, session.projectId))) {
      return { error: "User not found." };
    }
    await prisma.user.update({ where: { id }, data: { status: false } });
    await auditTenant(session, "DISABLE", "User", id);
    revalidatePath(`/t/${session.projectSlug}/users`);
    return { success: "User disabled." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

type PermissionRow = {
  moduleKey: string;
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export async function savePermissions(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "edit");
    const role = text(formData, "role");
    const raw = text(formData, "permissions");

    if (!ROLES.includes(role as (typeof ROLES)[number])) {
      return { error: "Invalid role." };
    }
    if (role === "ADMIN") {
      return { error: "Admin permissions are fixed and cannot be edited." };
    }

    let rows: PermissionRow[];
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the permission matrix." };
    }
    if (!Array.isArray(rows)) return { error: "Invalid permission data." };

    await prisma.$transaction(
      rows.map((row) =>
        prisma.rolePermission.upsert({
          where: {
            projectId_role_moduleKey: {
              projectId: session.projectId,
              role: role as (typeof ROLES)[number],
              moduleKey: row.moduleKey,
            },
          },
          create: {
            projectId: session.projectId,
            role: role as (typeof ROLES)[number],
            moduleKey: row.moduleKey,
            canView: row.canView,
            canAdd: row.canAdd,
            canEdit: row.canEdit,
            canDelete: row.canDelete,
          },
          update: {
            canView: row.canView,
            canAdd: row.canAdd,
            canEdit: row.canEdit,
            canDelete: row.canDelete,
          },
        }),
      ),
    );
    await auditTenant(session, "UPDATE", "RolePermissions", role, {
      count: rows.length,
    });
    revalidatePath(`/t/${session.projectSlug}/permissions`);
    return { success: "Permissions updated." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Creates portal accounts for existing students and teachers that predate
 * automatic provisioning. Safe to run repeatedly.
 */
export async function backfillPortalAccountsAction(
  _prev: FormState,
  _formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "add");
    const result = await backfillPortalAccounts(session.projectId);
    await auditTenant(session, "BACKFILL", "User", null, {
      created: result.created,
    });
    revalidatePath(`/t/${session.projectSlug}/users`);
    return {
      success: `Created ${result.created} portal account(s); ${result.existing} already existed.${
        result.skipped.length
          ? ` ${result.skipped.length} skipped — ${result.skipped[0]}.`
          : ""
      }`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Letters and digits, with at least one of each and enough length. */
function temporaryPassword(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let body = "";
  for (let index = 0; index < 10; index += 1) {
    body += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${body}A7`;
}

/**
 * Gives a user a new password. One may be typed in; otherwise a temporary one
 * is made and shown once, to be handed over and changed at the first login.
 */
export async function resetUserPassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "edit");
    const id = text(formData, "id");
    const typed = String(formData.get("password") ?? "");
    if (!(await tenantOwns(prisma.user, id, session.projectId))) {
      return { error: "User not found." };
    }
    const password = typed || temporaryPassword();
    const problem = passwordProblem(password);
    if (problem) return { error: problem };
    const user = await prisma.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(password) },
      select: { email: true },
    });
    await auditTenant(session, "RESET_PASSWORD", "User", id, {
      typed: Boolean(typed),
    });
    revalidatePath(`/t/${session.projectSlug}/users`);
    return {
      success: `New password for ${user.email}: ${password}${typed ? "" : " (shown once — hand it over safely)"}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Deletes a user account. The account signed in and the last administrator of
 * the institution cannot be removed; a user with records keeps those, so a
 * failed delete asks for a disable instead.
 */
export async function deleteUser(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "UserManagement", "delete");
    const id = text(formData, "id");
    if (id === session.sub) {
      return { error: "You cannot delete your own account." };
    }
    const user = await prisma.user.findFirst({
      where: { id, projectId: session.projectId },
      select: { role: true, email: true, studentId: true, teacherId: true },
    });
    if (!user) return { error: "User not found." };
    if (user.role === "ADMIN") {
      const admins = await prisma.user.count({
        where: { projectId: session.projectId, role: "ADMIN", status: true },
      });
      if (admins <= 1) {
        return { error: "This is the last active administrator; another one must stay." };
      }
    }
    await prisma.$transaction(async (tx) => {
      // A portal account belongs to its profile; deleting it must not delete
      // the student or teacher record itself.
      await tx.user.update({
        where: { id },
        data: { studentId: null, teacherId: null },
      });
      await tx.user.delete({ where: { id } });
    });
    await auditTenant(session, "DELETE", "User", id, { email: user.email });
    revalidatePath(`/t/${session.projectSlug}/users`);
    return { success: `User ${user.email} deleted.` };
  } catch (error) {
    const foreignKey =
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
    return {
      error: foreignKey
        ? "This user has records that point to the account. Disable it instead."
        : errorMessage(error),
    };
  }
}
