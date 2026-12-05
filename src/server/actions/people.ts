"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { assertQuota, QuotaExceededError } from "@/lib/quota";
import { saveProfilePhoto } from "@/lib/storage";
import {
  auditTenant,
  bool,
  dateOrNull,
  decimal,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, path: string) {
  revalidatePath(`/t/${slug}/${path}`);
}

async function nextCode(
  projectId: string,
  kind: "student" | "teacher" | "staff" | "committee",
): Promise<string> {
  const year = new Date().getFullYear();
  const prefixes = {
    student: `STD-${year}-`,
    teacher: "T-",
    staff: "S-",
    committee: "CM-",
  } as const;
  const prefix = prefixes[kind];
  const count =
    kind === "student"
      ? await prisma.student.count({ where: { projectId } })
      : kind === "teacher"
        ? await prisma.teacher.count({ where: { projectId } })
        : kind === "staff"
          ? await prisma.staff.count({ where: { projectId } })
          : await prisma.committeeMember.count({ where: { projectId } });

  for (let offset = 1; offset < 10000; offset += 1) {
    const code = `${prefix}${String(count + offset).padStart(4, "0")}`;
    const exists =
      kind === "student"
        ? await prisma.student.findFirst({ where: { projectId, code }, select: { id: true } })
        : kind === "teacher"
          ? await prisma.teacher.findFirst({ where: { projectId, code }, select: { id: true } })
          : kind === "staff"
            ? await prisma.staff.findFirst({ where: { projectId, code }, select: { id: true } })
            : await prisma.committeeMember.findFirst({ where: { projectId, code }, select: { id: true } });
    if (!exists) return code;
  }
  return `${prefix}${Date.now()}`;
}

// ─── Teachers ──────────────────────────────────────────────────────────

export async function saveTeacher(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Teachers", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    if (!name) return { error: "Teacher name is required." };

    const code =
      optionalText(formData, "code") ??
      (await nextCode(session.projectId, "teacher"));
    const status = bool(formData, "status");
    const photo = await saveProfilePhoto(
      formData.get("photo"),
      session.projectId,
      "teachers",
      code,
    );

    const data = {
      code,
      name,
      designation: optionalText(formData, "designation"),
      mobile: optionalText(formData, "mobile"),
      email: optionalText(formData, "email"),
      joinDate: dateOrNull(formData, "joinDate"),
      punchCode: optionalText(formData, "punchCode"),
      numericalOrder: int(formData, "numericalOrder", 0),
      address: optionalText(formData, "address"),
      status,
      ...(photo ? { photoUrl: photo } : {}),
    };

    if (id) {
      await requireActionPermission(session, "Teachers", "edit");
      await prisma.teacher.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Teacher", id, { name, code });
    } else {
      await assertQuota(session.projectId, "teachers");
      const created = await prisma.teacher.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "Teacher", created.id, { name, code });
    }
    revalidate(session.projectSlug, "teachers");
    return { success: "Teacher saved." };
  } catch (error) {
    if (error instanceof QuotaExceededError) return { error: error.message };
    return { error: errorMessage(error) };
  }
}

export async function deleteTeacher(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Teachers", "delete");
    const id = text(formData, "id");
    await prisma.$transaction([
      prisma.teacher.update({
        where: { id },
        data: { deletedAt: new Date(), status: false },
      }),
      prisma.user.updateMany({
        where: { projectId: session.projectId, teacherId: id },
        data: { status: false },
      }),
    ]);
    await auditTenant(session, "DELETE", "Teacher", id);
    revalidate(session.projectSlug, "teachers");
    return { success: "Teacher deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ─── Staff ─────────────────────────────────────────────────────────────

export async function saveStaff(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Staffs", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    if (!name) return { error: "Staff name is required." };

    const code =
      optionalText(formData, "code") ?? (await nextCode(session.projectId, "staff"));
    const photo = await saveProfilePhoto(
      formData.get("photo"),
      session.projectId,
      "staffs",
      code,
    );
    const data = {
      code,
      name,
      designation: optionalText(formData, "designation"),
      mobile: optionalText(formData, "mobile"),
      email: optionalText(formData, "email"),
      joinDate: dateOrNull(formData, "joinDate"),
      numericalOrder: int(formData, "numericalOrder", 0),
      address: optionalText(formData, "address"),
      status: bool(formData, "status"),
      ...(photo ? { photoUrl: photo } : {}),
    };

    if (id) {
      await requireActionPermission(session, "Staffs", "edit");
      await prisma.staff.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Staff", id, { name, code });
    } else {
      const created = await prisma.staff.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "Staff", created.id, { name, code });
    }
    revalidate(session.projectSlug, "staff");
    return { success: "Staff member saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteStaff(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Staffs", "delete");
    const id = text(formData, "id");
    await prisma.staff.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "Staff", id);
    revalidate(session.projectSlug, "staff");
    return { success: "Staff member deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ─── Committee ─────────────────────────────────────────────────────────

export async function saveCommitteeMember(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Committee", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    if (!name) return { error: "Member name is required." };

    const code =
      optionalText(formData, "code") ??
      (await nextCode(session.projectId, "committee"));
    const photo = await saveProfilePhoto(
      formData.get("photo"),
      session.projectId,
      "committee",
      code,
    );
    const data = {
      code,
      name,
      designation: optionalText(formData, "designation"),
      mobile: optionalText(formData, "mobile"),
      email: optionalText(formData, "email"),
      endDate: dateOrNull(formData, "endDate"),
      status: bool(formData, "status"),
      ...(photo ? { photoUrl: photo } : {}),
    };

    if (id) {
      await requireActionPermission(session, "Committee", "edit");
      await prisma.committeeMember.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "CommitteeMember", id, { name, code });
    } else {
      const created = await prisma.committeeMember.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "CommitteeMember", created.id, {
        name,
        code,
      });
    }
    revalidate(session.projectSlug, "committee");
    return { success: "Committee member saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteCommitteeMember(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Committee", "delete");
    const id = text(formData, "id");
    await prisma.committeeMember.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await auditTenant(session, "DELETE", "CommitteeMember", id);
    revalidate(session.projectSlug, "committee");
    return { success: "Committee member deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ─── Students ──────────────────────────────────────────────────────────

export async function saveStudent(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Students", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const classId = text(formData, "classId");
    const houseId = text(formData, "houseId");
    const status = text(formData, "status") || "ACTIVE";

    if (!name) return { error: "Student name is required." };
    if (!classId) return { error: "Select a class." };
    if (!houseId) return { error: "Select a section." };
    if (!["ACTIVE", "INACTIVE", "TC"].includes(status)) {
      return { error: "Invalid status." };
    }
    const house = await prisma.house.findFirst({
      where: { id: houseId, projectId: session.projectId },
    });
    if (!house || house.classId !== classId) {
      return { error: "The selected section does not belong to that class." };
    }
    const group = text(formData, "group") || "COMMON";

    const code =
      optionalText(formData, "code") ??
      (await nextCode(session.projectId, "student"));
    const photo = await saveProfilePhoto(
      formData.get("photo"),
      session.projectId,
      "students",
      code,
    );

    const data = {
      code,
      roll: int(formData, "roll", 0),
      classId,
      houseId,
      group: group as
        | "COMMON"
        | "SCIENCE"
        | "HUMANITIES"
        | "BUSINESS_STUDIES",
      session: optionalText(formData, "session"),
      status: status as "ACTIVE" | "INACTIVE" | "TC",
      name,
      nameBangla: optionalText(formData, "nameBangla"),
      fatherName: optionalText(formData, "fatherName"),
      motherName: optionalText(formData, "motherName"),
      guardianName: optionalText(formData, "guardianName"),
      guardianMobile: optionalText(formData, "guardianMobile"),
      studentMobile: optionalText(formData, "studentMobile"),
      dob: dateOrNull(formData, "dob"),
      gender: optionalText(formData, "gender") as "MALE" | "FEMALE" | null,
      religion: optionalText(formData, "religion") as
        | "ISLAM"
        | "HINDUISM"
        | "CHRISTIANITY"
        | "BUDDHISM"
        | "OTHERS"
        | null,
      bloodGroup: optionalText(formData, "bloodGroup") as
        | "A_POSITIVE"
        | "A_NEGATIVE"
        | "B_POSITIVE"
        | "B_NEGATIVE"
        | "AB_POSITIVE"
        | "AB_NEGATIVE"
        | "O_POSITIVE"
        | "O_NEGATIVE"
        | null,
      nid: optionalText(formData, "nid"),
      birthCertNo: optionalText(formData, "birthCertNo"),
      presentAddress: optionalText(formData, "presentAddress"),
      permanentAddress: optionalText(formData, "permanentAddress"),
      ...(photo ? { photoUrl: photo } : {}),
    };

    if (id) {
      await requireActionPermission(session, "Students", "edit");
      await prisma.student.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Student", id, { name, code });
      revalidate(session.projectSlug, `students/${id}`);
    } else {
      if (status === "ACTIVE") {
        await assertQuota(session.projectId, "students");
      }
      const created = await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: { projectId: session.projectId, ...data },
        });
        const subjects = await tx.subject.findMany({
          where: {
            projectId: session.projectId,
            classId,
            deletedAt: null,
            status: true,
          },
          select: { id: true },
        });
        if (subjects.length > 0) {
          await tx.studentSubject.createMany({
            data: subjects.map((subject) => ({
              projectId: session.projectId,
              studentId: student.id,
              subjectId: subject.id,
              type: "MAJOR" as const,
            })),
            skipDuplicates: true,
          });
        }
        const feePackage = await tx.feePackage.findFirst({
          where: {
            projectId: session.projectId,
            isActive: true,
            deletedAt: null,
            OR: [{ classId }, { classId: null }],
          },
          orderBy: { classId: "desc" },
        });
        await tx.studentFeeAccount.create({
          data: {
            projectId: session.projectId,
            studentId: student.id,
            packageId: feePackage?.id ?? null,
          },
        });
        return student;
      });
      await auditTenant(session, "CREATE", "Student", created.id, {
        name,
        code,
      });
      revalidate(session.projectSlug, "students");
      return { success: `Student created (${code}).` };
    }
    revalidate(session.projectSlug, "students");
    return { success: "Student saved." };
  } catch (error) {
    if (error instanceof QuotaExceededError) return { error: error.message };
    return { error: errorMessage(error) };
  }
}

export async function deleteStudent(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Students", "delete");
    const id = text(formData, "id");
    await prisma.$transaction([
      prisma.student.update({
        where: { id },
        data: { deletedAt: new Date(), status: "INACTIVE" },
      }),
      prisma.user.updateMany({
        where: { projectId: session.projectId, studentId: id },
        data: { status: false },
      }),
    ]);
    await auditTenant(session, "DELETE", "Student", id);
    revalidate(session.projectSlug, "students");
    return { success: "Student deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function setStudentStatus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Students", "edit");
    const id = text(formData, "id");
    const status = text(formData, "status");
    if (!["ACTIVE", "INACTIVE", "TC"].includes(status)) {
      return { error: "Invalid status." };
    }
    if (status === "ACTIVE") {
      await assertQuota(session.projectId, "students");
    }
    await prisma.student.update({
      where: { id },
      data: {
        status: status as "ACTIVE" | "INACTIVE" | "TC",
        ...(status === "TC"
          ? { tcReason: optionalText(formData, "reason"), tcDate: new Date() }
          : {}),
      },
    });
    await auditTenant(session, "STATUS", "Student", id, { status });
    revalidate(session.projectSlug, "students");
    revalidate(session.projectSlug, `students/${id}`);
    return { success: "Student status updated." };
  } catch (error) {
    if (error instanceof QuotaExceededError) return { error: error.message };
    return { error: errorMessage(error) };
  }
}

export async function saveStudentSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Students", "edit");
    const studentId = text(formData, "studentId");
    const raw = text(formData, "subjects");

    let rows: Array<{ subjectId: string; type: "MAJOR" | "FOURTH" | "ADDITIONAL" }>;
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read subject selections." };
    }
    if (!Array.isArray(rows)) return { error: "Invalid subject selections." };

    const fourthCount = rows.filter((row) => row.type === "FOURTH").length;
    if (fourthCount > 1) {
      return { error: "Only one fourth subject can be selected." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentSubject.deleteMany({
        where: { projectId: session.projectId, studentId },
      });
      if (rows.length > 0) {
        await tx.studentSubject.createMany({
          data: rows.map((row) => ({
            projectId: session.projectId,
            studentId,
            subjectId: row.subjectId,
            type: row.type,
          })),
          skipDuplicates: true,
        });
      }
    });
    await auditTenant(session, "UPDATE", "StudentSubjects", studentId, {
      count: rows.length,
    });
    revalidate(session.projectSlug, `students/${studentId}`);
    return { success: "Subjects saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export { decimal };
