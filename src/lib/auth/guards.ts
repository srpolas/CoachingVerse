import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { TenantRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { slugFromHost } from "@/lib/tenant";
import {
  getSession,
  type PlatformSession,
  type TenantSession,
} from "@/lib/auth/session";
import {
  can,
  defaultPermissions,
  type ModulePermission,
  type PermissionAction,
  type PermissionMap,
} from "@/lib/permissions";

export class PermissionDeniedError extends Error {
  constructor(moduleKey: string, action: string) {
    super(`You do not have permission to ${action} ${moduleKey}.`);
    this.name = "PermissionDeniedError";
  }
}

export async function getPlatformSession(): Promise<PlatformSession | null> {
  const session = await getSession();
  return session?.kind === "platform" ? session : null;
}

export async function getTenantSession(): Promise<TenantSession | null> {
  const session = await getSession();
  return session?.kind === "tenant" ? session : null;
}

export async function requirePlatformAdmin(): Promise<PlatformSession> {
  const session = await getPlatformSession();
  if (!session) redirect("/superadmin/login");
  return session;
}

export async function tenantLoginPath(slug: string): Promise<string> {
  const host = (await headers()).get("host") ?? "";
  const sub = slugFromHost(host);
  return sub === slug ? "/login" : `/t/${slug}/login`;
}

export async function requireTenantSession(project: {
  id: string;
  slug: string;
}): Promise<TenantSession> {
  const session = await getTenantSession();
  if (!session) redirect(await tenantLoginPath(project.slug));
  if (session.projectId !== project.id) {
    redirect(await tenantLoginPath(project.slug));
  }
  return session;
}

export const getPermissionMap = cache(
  async (projectId: string, role: TenantRole): Promise<PermissionMap> => {
    const rows = await prisma.rolePermission.findMany({
      where: { projectId, role },
    });
    const map: PermissionMap = {};
    for (const row of rows) {
      map[row.moduleKey] = {
        view: row.canView,
        add: row.canAdd,
        edit: row.canEdit,
        delete: row.canDelete,
      };
    }
    // Fall back to defaults for any module not yet persisted.
    const fallback = defaultPermissions(role);
    for (const [key, value] of Object.entries(fallback)) {
      if (!map[key]) map[key] = value;
    }
    return map;
  },
);

export async function getPermissionsForSession(
  session: TenantSession,
): Promise<PermissionMap> {
  if (session.role === "ADMIN") {
    const map: PermissionMap = {};
    for (const key of Object.keys(defaultPermissions("ADMIN"))) {
      map[key] = { view: true, add: true, edit: true, delete: true };
    }
    return map;
  }
  return getPermissionMap(session.projectId, session.role);
}

export async function canUser(
  session: TenantSession,
  moduleKey: string,
  action: PermissionAction,
): Promise<boolean> {
  const permissions = await getPermissionsForSession(session);
  return can(permissions, moduleKey, action);
}

export async function requirePermission(
  session: TenantSession,
  moduleKey: string,
  action: PermissionAction,
): Promise<void> {
  const allowed = await canUser(session, moduleKey, action);
  if (!allowed) throw new PermissionDeniedError(moduleKey, action);
}

export function permissionFor(
  permissions: PermissionMap,
  moduleKey: string,
): ModulePermission | undefined {
  return permissions[moduleKey];
}
