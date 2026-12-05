import "server-only";
import { prisma } from "@/lib/db";
import type { TenantSession } from "@/lib/auth/session";

/**
 * Resolves the signed-in account to its student or teacher record. Portal pages
 * must never trust an id from the URL — the link is read from the account.
 */
export async function loadPortalStudent(session: TenantSession) {
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { studentId: true },
  });
  if (!user?.studentId) return null;
  return prisma.student.findFirst({
    where: {
      id: user.studentId,
      projectId: session.projectId,
      deletedAt: null,
    },
    include: {
      house: { select: { name: true } },
      class: { select: { name: true } },
    },
  });
}

export async function loadPortalTeacher(session: TenantSession) {
  const user = await prisma.user.findFirst({
    where: { id: session.sub, projectId: session.projectId },
    select: { teacherId: true },
  });
  if (!user?.teacherId) return null;
  return prisma.teacher.findFirst({
    where: {
      id: user.teacherId,
      projectId: session.projectId,
      deletedAt: null,
    },
    include: {
      subjectTeachers: {
        include: {
          subject: {
            include: { class: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });
}

export type PortalStudent = Awaited<ReturnType<typeof loadPortalStudent>>;
export type PortalTeacher = Awaited<ReturnType<typeof loadPortalTeacher>>;
