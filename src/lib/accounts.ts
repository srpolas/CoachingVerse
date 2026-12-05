import { prisma } from "./db";
import { hashPassword } from "./passwords";

export type PortalAccountInput = {
  id: string;
  name: string;
  code: string;
  /** Guardian mobile for students, own mobile for teachers. */
  mobile: string | null;
  role: "STUDENT" | "TEACHER";
};

export type ProvisionResult =
  | { ok: true; created: boolean; username: string }
  | { ok: false; reason: string };

/** Usernames are stored case-insensitively so login can type the ID either way. */
export function loginUsername(code: string): string {
  return code.trim().toLowerCase();
}

/**
 * Ensures a portal account exists for a student or teacher.
 *
 * Username = the person's ID code. Initial password = their mobile number
 * (guardian mobile for students). An existing account keeps its password —
 * editing a mobile later never silently resets it; the user changes it from
 * their profile page.
 */
export async function ensurePortalAccount(
  projectId: string,
  person: PortalAccountInput,
): Promise<ProvisionResult> {
  const username = loginUsername(person.code);
  if (!username) return { ok: false, reason: "no ID code" };

  const where =
    person.role === "STUDENT"
      ? { projectId, studentId: person.id }
      : { projectId, teacherId: person.id };
  const existing = await prisma.user.findFirst({ where });

  if (existing) {
    if (existing.email !== username || existing.name !== person.name) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { email: username, name: person.name },
      });
    }
    return { ok: true, created: false, username };
  }

  const initialPassword = (person.mobile ?? "").replace(/\D/g, "");
  if (initialPassword.length < 6) {
    return { ok: false, reason: "no mobile number on file" };
  }
  const taken = await prisma.user.findFirst({
    where: { projectId, email: username },
    select: { id: true },
  });
  if (taken) {
    return {
      ok: false,
      reason: `username "${username}" is already used by another account`,
    };
  }

  await prisma.user.create({
    data: {
      projectId,
      email: username,
      passwordHash: await hashPassword(initialPassword),
      name: person.name,
      role: person.role,
      ...(person.role === "STUDENT"
        ? { studentId: person.id }
        : { teacherId: person.id }),
    },
  });
  return { ok: true, created: true, username };
}

/**
 * Creates portal accounts for every active student and teacher that does not
 * have one yet. Used when enabling portal login on an existing tenant.
 */
export async function backfillPortalAccounts(projectId: string) {
  const [students, teachers] = await Promise.all([
    prisma.student.findMany({
      where: { projectId, deletedAt: null, status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        code: true,
        guardianMobile: true,
        studentMobile: true,
      },
    }),
    prisma.teacher.findMany({
      where: { projectId, deletedAt: null },
      select: { id: true, name: true, code: true, mobile: true },
    }),
  ]);

  let created = 0;
  let existing = 0;
  const skipped: string[] = [];

  for (const student of students) {
    const result = await ensurePortalAccount(projectId, {
      id: student.id,
      name: student.name,
      code: student.code,
      mobile: student.guardianMobile ?? student.studentMobile,
      role: "STUDENT",
    });
    if (!result.ok) skipped.push(`${student.code}: ${result.reason}`);
    else if (result.created) created += 1;
    else existing += 1;
  }
  for (const teacher of teachers) {
    const result = await ensurePortalAccount(projectId, {
      id: teacher.id,
      name: teacher.name,
      code: teacher.code,
      mobile: teacher.mobile,
      role: "TEACHER",
    });
    if (!result.ok) skipped.push(`${teacher.code}: ${result.reason}`);
    else if (result.created) created += 1;
    else existing += 1;
  }

  return { created, existing, skipped };
}
