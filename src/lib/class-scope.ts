import "server-only";
import { getSession, type TenantSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { isClassAllowed, parseClassScope } from "@/lib/class-scope-rules";

export { isClassAllowed, parseClassScope };

/** Class ids the signed-in account is limited to, or null for every class. */
export async function userClassScope(session: TenantSession): Promise<string[] | null> {
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { allowedClassIds: true },
  });
  return parseClassScope(user?.allowedClassIds);
}

/**
 * Scope for shared page loaders that only receive a project id. Public and
 * platform callers, and requests for another project, are left unrestricted.
 */
export async function currentClassScope(projectId: string): Promise<string[] | null> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || session.projectId !== projectId) {
    return null;
  }
  return userClassScope(session);
}

/** Reason an action may not touch a class, or null when it is in scope. */
export async function classScopeProblem(
  session: TenantSession,
  classId: string,
): Promise<string | null> {
  const scope = await userClassScope(session);
  return isClassAllowed(scope, classId)
    ? null
    : "This class is outside the classes allowed for your account.";
}
