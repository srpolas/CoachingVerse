import { prisma } from "./db";

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";

export const RESERVED_SLUGS = new Set([
  "www",
  "api",
  "app",
  "admin",
  "superadmin",
  "static",
  "assets",
  "mail",
]);

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/.test(slug) && !RESERVED_SLUGS.has(slug);
}

export function hostnameWithoutPort(host: string): string {
  return host.split(":")[0]?.toLowerCase() ?? "";
}

export function slugFromHost(host: string): string | null {
  const hostname = hostnameWithoutPort(host);
  const rootHost = ROOT_DOMAIN.split(":")[0]?.toLowerCase() ?? "localhost";
  if (!hostname || hostname === rootHost || hostname === `www.${rootHost}`) {
    return null;
  }
  if (hostname.endsWith(`.${rootHost}`)) {
    const sub = hostname.slice(0, -(rootHost.length + 1));
    return sub.includes(".") ? null : sub;
  }
  return null;
}

export async function getProjectBySlug(slug: string) {
  if (!isValidSlug(slug)) return null;
  return prisma.project.findUnique({
    where: { slug },
    include: {
      settings: true,
      subscriptions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { package: true },
      },
    },
  });
}
