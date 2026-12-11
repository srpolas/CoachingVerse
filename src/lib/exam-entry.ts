import type { TenantRole } from "@prisma/client";

/** Roles that may keep working after an exam is locked or its deadline passed. */
export const ENTRY_EXEMPT_ROLES: TenantRole[] = ["ADMIN", "EXAM_COMMITTEE"];

/**
 * Why mark entry is closed for this user, or null while it is open. Locking
 * an exam or passing its deadline stops teachers; administrators can still
 * correct marks.
 */
export function entryClosedReason(
  exam: { entryDisabled: boolean; closeDate: Date | null },
  role: TenantRole,
): string | null {
  if (ENTRY_EXEMPT_ROLES.includes(role)) return null;
  if (exam.entryDisabled) return "Mark entry is disabled for this exam.";
  if (exam.closeDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (today > exam.closeDate) {
      return "The mark entry deadline for this exam has passed.";
    }
  }
  return null;
}

/** Same rule for class tests, which follow the exam they feed. */
export function classTestEntryClosedReason(
  exam: { classTestEntryDisabled: boolean; closeDate: Date | null },
  role: TenantRole,
): string | null {
  return entryClosedReason(
    { entryDisabled: exam.classTestEntryDisabled, closeDate: exam.closeDate },
    role,
  );
}
