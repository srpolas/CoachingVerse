"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  STUDENT_SUBJECT_TYPES,
  parseIdList,
  type StudentSubjectType,
} from "@/lib/academic";
import {
  auditTenant,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, path: string) {
  revalidatePath(`/t/${slug}/${path}`);
}

function isSubjectType(value: string): value is StudentSubjectType {
  return (STUDENT_SUBJECT_TYPES as readonly string[]).includes(value);
}

/**
 * A student may hold one fourth subject, because the grading engine adds its
 * bonus once. Returns an error message when the pending change would break
 * that rule, or null when it is safe.
 */
async function fourthConflict(
  projectId: string,
  studentIds: string[],
  subjectIds: string[],
  type: StudentSubjectType,
): Promise<string | null> {
  if (type !== "FOURTH") return null;
  if (subjectIds.length > 1) {
    return "A student can have only one fourth subject. Assign fourth subjects one at a time.";
  }
  const rows = await prisma.studentSubject.findMany({
    where: {
      projectId,
      studentId: { in: studentIds },
      type: "FOURTH",
      subjectId: { notIn: subjectIds },
    },
    select: {
      student: { select: { name: true } },
      subject: { select: { name: true } },
    },
    take: 4,
  });
  if (rows.length === 0) return null;
  const listed = rows
    .slice(0, 3)
    .map((row) => `${row.student.name} (${row.subject.name})`)
    .join(", ");
  const more = rows.length > 3 ? ` and ${rows.length - 3} more` : "";
  return `Already holding a fourth subject: ${listed}${more}. Remove it first, or include it in this assignment to change its type.`;
}

/**
 * Assigns the chosen subjects to every chosen student. Existing enrollments
 * for those pairs keep their row and only change type; nothing is removed.
 */
export async function bulkAssignStudentSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const studentIds = parseIdList(formData.get("studentIds"));
    const subjectIds = parseIdList(formData.get("subjectIds"));
    const type = text(formData, "type");

    if (studentIds.length === 0 || subjectIds.length === 0) {
      return { error: "Select at least one student and one subject." };
    }
    if (!isSubjectType(type)) return { error: "Select an assignment type." };

    const projectId = session.projectId;
    const [students, subjects] = await Promise.all([
      prisma.student.findMany({
        where: { projectId, id: { in: studentIds }, deletedAt: null },
        select: { id: true, name: true, classId: true },
      }),
      prisma.subject.findMany({
        where: { projectId, id: { in: subjectIds }, deletedAt: null },
        select: { id: true, name: true, classId: true },
      }),
    ]);
    if (students.length === 0) return { error: "No matching students." };
    if (subjects.length === 0) return { error: "No matching subjects." };

    for (const subject of subjects) {
      const elsewhere = students.find(
        (student) => student.classId !== subject.classId,
      );
      if (elsewhere) {
        return {
          error: `"${subject.name}" is not a subject of ${elsewhere.name}'s class.`,
        };
      }
    }

    const conflict = await fourthConflict(
      projectId,
      students.map((student) => student.id),
      subjects.map((subject) => subject.id),
      type,
    );
    if (conflict) return { error: conflict };

    const count = await prisma.$transaction(async (tx) => {
      const existing = await tx.studentSubject.findMany({
        where: {
          projectId,
          studentId: { in: students.map((student) => student.id) },
          subjectId: { in: subjects.map((subject) => subject.id) },
        },
        select: { id: true, studentId: true, subjectId: true },
      });
      const present = new Set(
        existing.map((row) => `${row.studentId}:${row.subjectId}`),
      );
      const fresh: Array<{
        projectId: string;
        studentId: string;
        subjectId: string;
        type: StudentSubjectType;
      }> = [];
      for (const student of students) {
        for (const subject of subjects) {
          if (present.has(`${student.id}:${subject.id}`)) continue;
          fresh.push({
            projectId,
            studentId: student.id,
            subjectId: subject.id,
            type,
          });
        }
      }
      if (fresh.length > 0) {
        await tx.studentSubject.createMany({ data: fresh, skipDuplicates: true });
      }
      if (existing.length > 0) {
        await tx.studentSubject.updateMany({
          where: { id: { in: existing.map((row) => row.id) } },
          data: { type },
        });
      }
      return fresh.length + existing.length;
    });

    await auditTenant(session, "UPDATE", "StudentSubjects", null, {
      students: students.length,
      subjects: subjects.length,
      type,
      count,
    });
    revalidate(session.projectSlug, "student-subjects");
    revalidate(session.projectSlug, "subject-assignments");
    for (const student of students) {
      revalidate(session.projectSlug, `student-subjects/${student.id}`);
      revalidate(session.projectSlug, `students/${student.id}`);
    }
    return {
      success: `Assigned subjects to students. (${count} record${count === 1 ? "" : "s"} processed)`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Adds one subject to one student, or changes its type if already enrolled. */
export async function addStudentSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const studentId = text(formData, "studentId");
    const subjectId = text(formData, "subjectId");
    const type = text(formData, "type");
    if (!isSubjectType(type)) return { error: "Select an assignment type." };

    const projectId = session.projectId;
    const [student, subject] = await Promise.all([
      prisma.student.findFirst({
        where: { id: studentId, projectId, deletedAt: null },
        select: { id: true, name: true, classId: true },
      }),
      prisma.subject.findFirst({
        where: { id: subjectId, projectId, deletedAt: null },
        select: { id: true, name: true, classId: true },
      }),
    ]);
    if (!student) return { error: "Student not found." };
    if (!subject) return { error: "Select a subject." };
    if (subject.classId !== student.classId) {
      return {
        error: `"${subject.name}" is not a subject of ${student.name}'s class.`,
      };
    }

    const conflict = await fourthConflict(projectId, [student.id], [subject.id], type);
    if (conflict) return { error: conflict };

    await prisma.studentSubject.upsert({
      where: {
        projectId_studentId_subjectId: { projectId, studentId, subjectId },
      },
      create: { projectId, studentId, subjectId, type },
      update: { type },
    });
    await auditTenant(session, "UPDATE", "StudentSubjects", studentId, {
      subjectId,
      type,
    });
    revalidate(session.projectSlug, `student-subjects/${studentId}`);
    revalidate(session.projectSlug, `students/${studentId}`);
    return { success: "Subject added." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function removeStudentSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const id = text(formData, "id");
    const studentId = optionalText(formData, "studentId");
    const row = await prisma.studentSubject.findFirst({
      where: { id, projectId: session.projectId },
      select: { id: true, studentId: true },
    });
    if (!row) return { error: "Enrollment not found." };
    await prisma.studentSubject.delete({ where: { id: row.id } });
    await auditTenant(session, "DELETE", "StudentSubjects", id);
    revalidate(session.projectSlug, "student-subjects");
    revalidate(session.projectSlug, `student-subjects/${row.studentId}`);
    revalidate(session.projectSlug, `students/${row.studentId}`);
    return { success: "Subject removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function removeAllStudentSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const studentId = text(formData, "studentId");
    const student = await prisma.student.findFirst({
      where: { id: studentId, projectId: session.projectId },
      select: { id: true },
    });
    if (!student) return { error: "Student not found." };
    const result = await prisma.studentSubject.deleteMany({
      where: { projectId: session.projectId, studentId },
    });
    await auditTenant(session, "DELETE", "StudentSubjects", studentId, {
      count: result.count,
    });
    revalidate(session.projectSlug, "student-subjects");
    revalidate(session.projectSlug, `student-subjects/${studentId}`);
    revalidate(session.projectSlug, `students/${studentId}`);
    return { success: "All subjects removed for the student." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
