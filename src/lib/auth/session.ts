import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { TenantRole } from "@prisma/client";

export type PlatformSession = {
  kind: "platform";
  sub: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN";
};

export type TenantSession = {
  kind: "tenant";
  sub: string;
  name: string;
  email: string;
  role: TenantRole;
  projectId: string;
  projectSlug: string;
};

export type Session = PlatformSession | TenantSession;

export const PLATFORM_COOKIE = "cv_platform";
export const TENANT_COOKIE = "cv_tenant";
const MAX_AGE = 60 * 60 * 24 * 7;

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not configured.");
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(
  session: Session,
): Promise<string> {
  return new SignJWT({ ...session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySessionToken(
  token: string | undefined,
): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.kind !== "platform" && payload.kind !== "tenant") return null;
    if (typeof payload.sub !== "string") return null;
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export async function setSessionCookie(session: Session): Promise<void> {
  const token = await createSessionToken(session);
  const store = await cookies();
  store.set({
    name: session.kind === "platform" ? PLATFORM_COOKIE : TENANT_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie(kind: "platform" | "tenant"): Promise<void> {
  const store = await cookies();
  store.set({
    name: kind === "platform" ? PLATFORM_COOKIE : TENANT_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return (
    (await verifySessionToken(store.get(PLATFORM_COOKIE)?.value)) ??
    (await verifySessionToken(store.get(TENANT_COOKIE)?.value))
  );
}
