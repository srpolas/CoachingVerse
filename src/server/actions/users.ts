"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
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
