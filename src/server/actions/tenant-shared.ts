import "server-only";
import { prisma } from "@/lib/db";
import {
  canUser,
  getTenantSession,
} from "@/lib/auth/guards";
import type { TenantSession } from "@/lib/auth/session";
import type { PermissionAction } from "@/lib/permissions";
import { parseCalendarDate } from "@/lib/utils";

export type FormState = { error?: string; success?: string } | null;

export class ActionError extends Error {}

export async function requireActionSession(): Promise<TenantSession> {
  const session = await getTenantSession();
  if (!session) {
    throw new ActionError("Your session expired. Please sign in again.");
  }
  return session;
}

export async function requireActionPermission(
  session: TenantSession,
  moduleKey: string,
  action: PermissionAction,
) {
  const allowed = await canUser(session, moduleKey, action);
  if (!allowed) {
    throw new ActionError(
      `You do not have permission to ${action} ${moduleKey}.`,
    );
  }
}

export function text(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

export function optionalText(fd: FormData, key: string): string | null {
  const value = text(fd, key);
  return value === "" ? null : value;
}

export function int(fd: FormData, key: string, fallback = NaN): number {
  const raw = text(fd, key);
  if (raw === "") return fallback;
  const value = Number(raw);
  return Number.isInteger(value) ? value : fallback;
}

export function decimal(fd: FormData, key: string, fallback = NaN): number {
  const raw = text(fd, key);
  if (raw === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function bool(fd: FormData, key: string): boolean {
  return fd.get(key) === "on" || fd.get(key) === "true";
}

export function dateOrNull(fd: FormData, key: string): Date | null {
  const raw = text(fd, key);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * The calendar day typed into a date input, as midnight UTC. A date-only
 * column keeps the UTC date part of what it is given, so local midnight on a
 * server east of UTC would land on the day before.
 */
export function dateOnly(fd: FormData, key: string): Date | null {
  const typed = parseCalendarDate(text(fd, key));
  if (typed) return typed;
  const date = dateOrNull(fd, key);
  if (!date) return null;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof ActionError) return error.message;
  if (error instanceof Error && error.message.includes("Unique constraint")) {
    return "That record already exists. Check the code or name.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

export async function auditTenant(
  session: TenantSession,
  action: string,
  entity: string,
  entityId: string | null,
  details?: object,
) {
  await prisma.auditLog.create({
    data: {
      projectId: session.projectId,
      userId: session.sub,
      userEmail: session.email,
      action,
      entity,
      entityId,
      details: details as object,
    },
  });
}

type OwnedRowDelegate = {
  findFirst(args: {
    where: { id: string; projectId: string };
    select: { id: true };
  }): Promise<{ id: string } | null>;
};

/**
 * True when the row exists in the caller's institution. An action that
 * changes or removes a row by id checks this first, so an id belonging to
 * another institution cannot be edited.
 */
export async function tenantOwns(
  delegate: OwnedRowDelegate,
  id: string,
  projectId: string,
): Promise<boolean> {
  const row = await delegate.findFirst({
    where: { id, projectId },
    select: { id: true },
  });
  return row !== null;
}
