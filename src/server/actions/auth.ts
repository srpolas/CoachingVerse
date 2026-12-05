"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/passwords";
import {
  clearSessionCookie,
  setSessionCookie,
} from "@/lib/auth/session";
import { tenantLoginPath } from "@/lib/auth/guards";
import { getProjectBySlug } from "@/lib/tenant";

export type LoginState = { error?: string } | null;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function platformLogin(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Email and password are required." };

  const admin = await prisma.platformAdmin.findUnique({ where: { email } });
  if (!admin || !admin.status) return { error: "Invalid email or password." };

  const valid = await verifyPassword(password, admin.passwordHash);
  if (!valid) return { error: "Invalid email or password." };

  await prisma.platformAdmin.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });
  await prisma.platformAuditLog.create({
    data: {
      actor: { connect: { id: admin.id } },
      action: "LOGIN",
      entity: "PlatformAdmin",
      entityId: admin.id,
      ip: (await headers()).get("x-forwarded-for") ?? undefined,
    },
  });

  await setSessionCookie({
    kind: "platform",
    sub: admin.id,
    name: admin.name,
    email: admin.email,
    role: "SUPER_ADMIN",
  });
  redirect("/superadmin");
}

export async function platformLogout(): Promise<void> {
  await clearSessionCookie("platform");
  redirect("/superadmin/login");
}

export async function tenantLogin(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const slug = text(formData, "projectSlug");
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!slug || !email || !password) {
    return { error: "Email and password are required." };
  }

  const project = await getProjectBySlug(slug);
  if (!project) return { error: "Project not found." };
  if (project.status === "ARCHIVED") {
    return { error: "This project has been archived. Contact support." };
  }

  const user = await prisma.user.findFirst({
    where: { projectId: project.id, email, status: true },
  });
  if (!user) return { error: "Invalid email or password." };

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return { error: "Invalid email or password." };

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await prisma.userAccessLog.create({
    data: {
      projectId: project.id,
      userId: user.id,
      ip: (await headers()).get("x-forwarded-for") ?? undefined,
      userAgent: (await headers()).get("user-agent") ?? undefined,
    },
  });

  await setSessionCookie({
    kind: "tenant",
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    projectId: project.id,
    projectSlug: project.slug,
  });

  redirect(await tenantLoginPath(project.slug));
}

export async function tenantLogout(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  await clearSessionCookie("tenant");
  redirect(slug ? `/t/${slug}/login` : "/login");
}
