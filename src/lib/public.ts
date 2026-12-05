import "server-only";
import { prisma } from "@/lib/db";

/** Keeps the last 10 digits so +8801… and 01… compare equal. */
export function normalizeMobile(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export type PublicLookup =
  | { ok: true; student: NonNullable<Awaited<ReturnType<typeof loadStudent>>> }
  | { ok: false; reason: string };

async function loadStudent(projectId: string, code: string) {
  return prisma.student.findFirst({
    where: { projectId, code: code.trim(), deletedAt: null },
    include: {
      house: { select: { name: true } },
      class: { select: { name: true } },
    },
  });
}

/**
 * Public portal lookup: student code plus a contact number on file. A code
 * alone never releases a record — if no number is on file, the student is asked
 * to visit the office.
 */
export async function lookupStudent(
  projectId: string,
  code: string,
  mobile: string,
): Promise<PublicLookup> {
  const student = await loadStudent(projectId, code);
  if (!student) return { ok: false, reason: "No student found with that code." };

  const contacts = [student.guardianMobile, student.studentMobile]
    .filter((value): value is string => Boolean(value))
    .map(normalizeMobile)
    .filter((value) => value.length > 0);

  if (contacts.length === 0) {
    return {
      ok: false,
      reason: "No contact number is on file. Please contact the office.",
    };
  }
  if (!contacts.includes(normalizeMobile(mobile))) {
    return { ok: false, reason: "The contact number does not match our records." };
  }
  return { ok: true, student };
}
