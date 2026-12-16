import "server-only";
import { prisma } from "@/lib/db";
import { parseClassScope } from "@/lib/class-scope";
import type { TenantSession } from "@/lib/auth/session";

/**
 * Teachers may only touch marks for subjects assigned to them, and an account
 * with a class scope only for subjects of its classes. Every other role
 * relies on the module permission alone. Returns the reason entry is not
 * allowed, or null when it is.
 */
export async function assertTeacherOwnsSubject(
  session: TenantSession,
  subjectId: string,
): Promise<string | null> {
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { teacherId: true, allowedClassIds: true },
  });
  const scope = parseClassScope(user?.allowedClassIds);
  if (scope) {
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId },
      select: { classId: true },
    });
    if (!subject || !scope.includes(subject.classId)) {
      return "This class is outside the classes allowed for your account.";
    }
  }
  if (session.role !== "TEACHER") return null;
  if (!user?.teacherId) {
    return "No teacher profile is linked to your account.";
  }
  const assignment = await prisma.subjectTeacher.findFirst({
    where: {
      projectId: session.projectId,
      teacherId: user.teacherId,
      subjectId,
    },
    select: { id: true },
  });
  return assignment ? null : "You can only enter marks for your own subjects.";
}

/**
 * Subjects a teacher may enter marks for, or null for every other role.
 * A teacher without a linked profile gets an empty list.
 */
export async function teacherSubjectScope(
  session: TenantSession,
): Promise<{ subjectIds: string[]; classIds: string[] } | null> {
  if (session.role !== "TEACHER") return null;
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { teacherId: true },
  });
  const assignments = user?.teacherId
    ? await prisma.subjectTeacher.findMany({
        where: { projectId: session.projectId, teacherId: user.teacherId },
        select: { subjectId: true, subject: { select: { classId: true } } },
      })
    : [];
  return {
    subjectIds: assignments.map((row) => row.subjectId),
    classIds: [...new Set(assignments.map((row) => row.subject.classId))],
  };
}
