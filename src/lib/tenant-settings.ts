import "server-only";
import { prisma } from "@/lib/db";

/**
 * Per-institution options live as key/value rows so a module can add a
 * setting without a schema change. Keys are namespaced by module, e.g.
 * "admitCard.showPhoto".
 */
export async function getTenantSettings(
  projectId: string,
  keys: string[],
): Promise<Record<string, string>> {
  if (keys.length === 0) return {};
  const rows = await prisma.tenantSetting.findMany({
    where: { projectId, key: { in: keys } },
    select: { key: true, value: true },
  });
  const settings: Record<string, string> = {};
  for (const row of rows) settings[row.key] = row.value;
  return settings;
}

/** All saved options of one institution, keyed by setting key. */
export async function getAllTenantSettings(
  projectId: string,
): Promise<Record<string, string>> {
  const rows = await prisma.tenantSetting.findMany({
    where: { projectId },
    select: { key: true, value: true },
  });
  const settings: Record<string, string> = {};
  for (const row of rows) settings[row.key] = row.value;
  return settings;
}

export function settingText(
  settings: Record<string, string>,
  key: string,
  fallback = "",
): string {
  const value = settings[key];
  return value == null || value === "" ? fallback : value;
}

export function settingBool(
  settings: Record<string, string>,
  key: string,
  fallback: boolean,
): boolean {
  const value = settings[key];
  if (value == null || value === "") return fallback;
  return value === "true" || value === "1" || value === "on";
}

export function settingNumber(
  settings: Record<string, string>,
  key: string,
  fallback: number,
): number {
  const value = Number(settings[key]);
  return settings[key] == null || settings[key] === "" || !Number.isFinite(value)
    ? fallback
    : value;
}

export function settingJson<T>(
  settings: Record<string, string>,
  key: string,
  fallback: T,
): T {
  const value = settings[key];
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** How much of a class-test average carries into the main exam, in percent. */
export async function loadCarryPercent(projectId: string): Promise<number> {
  const settings = await getTenantSettings(projectId, ["classTest.carryPercent"]);
  const percent = settingNumber(settings, "classTest.carryPercent", 100);
  return percent > 0 && percent <= 100 ? percent : 100;
}
