/**
 * Pure rules for a user account's class scope. An empty or malformed value
 * means every class is allowed.
 */
export function parseClassScope(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = [
    ...new Set(
      value.filter((item): item is string => typeof item === "string" && item.length > 0),
    ),
  ];
  return ids.length > 0 ? ids : null;
}

export function isClassAllowed(
  scope: string[] | null,
  classId: string | null | undefined,
): boolean {
  if (!scope) return true;
  return Boolean(classId) && scope.includes(classId as string);
}
