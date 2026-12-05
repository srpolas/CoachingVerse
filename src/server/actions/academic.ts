"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  ActionError,
  auditTenant,
  bool,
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

export async function saveClass(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Classes", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const numericalOrder = int(formData, "numericalOrder", 0);
    const status = bool(formData, "status");

    if (name.length < 1) return { error: "Class name is required." };
    if (id) {
      await requireActionPermission(session, "Classes", "edit");
      await prisma.class.update({
        where: { id },
        data: { name, numericalOrder, status },
      });
      await auditTenant(session, "UPDATE", "Class", id, { name });
    } else {
      const created = await prisma.class.create({
        data: { projectId: session.projectId, name, numericalOrder, status },
      });
      await auditTenant(session, "CREATE", "Class", created.id, { name });
    }
    revalidate(session.projectSlug, "classes");
    return { success: "Class saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteClass(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Classes", "delete");
    const id = text(formData, "id");

    const students = await prisma.student.count({
      where: { projectId: session.projectId, classId: id, deletedAt: null },
    });
    if (students > 0) {
      return {
        error: `Cannot delete: ${students} student(s) are enrolled in this class.`,
      };
    }

    await prisma.$transaction([
      prisma.class.update({ where: { id }, data: { deletedAt: new Date() } }),
      prisma.house.updateMany({
        where: { projectId: session.projectId, classId: id },
        data: { deletedAt: new Date() },
      }),
      prisma.subject.updateMany({
        where: { projectId: session.projectId, classId: id },
        data: { deletedAt: new Date() },
      }),
      prisma.subjectAssignment.deleteMany({
        where: { projectId: session.projectId, classId: id },
      }),
    ]);
    await auditTenant(session, "DELETE", "Class", id);
    revalidate(session.projectSlug, "classes");
    return { success: "Class deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveHouse(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Classes", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const code = text(formData, "code").toUpperCase();
    const classId = text(formData, "classId");
    const teacherId = optionalText(formData, "teacherId");
    const shift = text(formData, "shift") || "DAY";
    const order = int(formData, "order", 0);
    const status = bool(formData, "status");

    if (!name) return { error: "Section name is required." };
    if (!code) return { error: "Section code is required." };
    if (!classId) return { error: "Select a class." };
    if (!["MORNING", "DAY", "EVENING"].includes(shift)) {
      return { error: "Invalid shift." };
    }

    if (id) {
      await requireActionPermission(session, "Classes", "edit");
      await prisma.house.update({
        where: { id },
        data: {
          name,
          code,
          classId,
          teacherId,
          shift: shift as "MORNING" | "DAY" | "EVENING",
          order,
          status,
        },
      });
      await auditTenant(session, "UPDATE", "House", id, { name, code });
    } else {
      const created = await prisma.house.create({
        data: {
          projectId: session.projectId,
          classId,
          name,
          code,
          teacherId,
          shift: shift as "MORNING" | "DAY" | "EVENING",
          order,
          status,
        },
      });
      await auditTenant(session, "CREATE", "House", created.id, { name, code });
    }
    revalidate(session.projectSlug, "houses");
    return { success: "Section saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteHouse(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Classes", "delete");
    const id = text(formData, "id");
    const students = await prisma.student.count({
      where: { projectId: session.projectId, houseId: id, deletedAt: null },
    });
    if (students > 0) {
      return {
        error: `Cannot delete: ${students} student(s) are in this section.`,
      };
    }
    await prisma.house.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "House", id);
    revalidate(session.projectSlug, "houses");
    return { success: "Section deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "add");
    const id = optionalText(formData, "id");
    const classId = text(formData, "classId");
    const name = text(formData, "name");
    const code = optionalText(formData, "code");
    const group = text(formData, "group") || "COMMON";
    const bindSubjectId = optionalText(formData, "bindSubjectId");
    const improveAmount = decimal(formData, "improveAmount", 0);
    const status = bool(formData, "status");

    if (!name) return { error: "Subject name is required." };
    if (!classId) return { error: "Select a class." };
    if (!["COMMON", "SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"].includes(group)) {
      return { error: "Invalid group." };
    }
    if (id && bindSubjectId && bindSubjectId === id) {
      return { error: "A subject cannot be bound to itself." };
    }

    const data = {
      classId,
      name,
      code,
      group: group as "COMMON" | "SCIENCE" | "HUMANITIES" | "BUSINESS_STUDIES",
      bindSubjectId,
      improveAmount,
      status,
    };

    if (id) {
      await requireActionPermission(session, "Subjects", "edit");
      await prisma.subject.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Subject", id, { name });
    } else {
      const created = await prisma.subject.create({
        data: { projectId: session.projectId, ...data },
      });
      await prisma.subjectMarkingOption.createMany({
        data: [
          {
            projectId: session.projectId,
            subjectId: created.id,
            componentKey: "CQ",
            label: "Creative Question",
            totalMark: 70,
            passMark: 23,
            convertTo: 70,
            convertPass: 23,
            includeClassTest: true,
            order: 0,
          },
          {
            projectId: session.projectId,
            subjectId: created.id,
            componentKey: "MCQ",
            label: "Multiple Choice",
            totalMark: 30,
            passMark: 10,
            convertTo: 30,
            convertPass: 10,
            includeClassTest: false,
            order: 1,
          },
        ],
      });
      await auditTenant(session, "CREATE", "Subject", created.id, { name });
    }
    revalidate(session.projectSlug, "subjects");
    return { success: "Subject saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "delete");
    const id = text(formData, "id");
    const marks = await prisma.examMark.count({
      where: { projectId: session.projectId, subjectId: id },
    });
    if (marks > 0) {
      return { error: "Cannot delete: marks already exist for this subject." };
    }
    await prisma.subject.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "Subject", id);
    revalidate(session.projectSlug, "subjects");
    return { success: "Subject deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

type ComponentInput = {
  key: string;
  label: string;
  total: number;
  pass: number;
  convertTo: number | null;
  convertPass: number | null;
  includeClassTest: boolean;
};

export async function saveSubjectComponents(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const subjectId = text(formData, "subjectId");
    const raw = text(formData, "components");

    let rows: ComponentInput[];
    try {
      rows = JSON.parse(raw) as ComponentInput[];
    } catch {
      return { error: "Could not read the component list." };
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return { error: "Add at least one assessment component." };
    }

    for (const row of rows) {
      if (!row.key || !row.label) {
        return { error: "Each component needs a code and a label." };
      }
      if (!Number.isFinite(row.total) || row.total <= 0) {
        return { error: "Component totals must be greater than zero." };
      }
      if (!Number.isFinite(row.pass) || row.pass < 0) {
        return { error: "Component pass marks cannot be negative." };
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.subjectMarkingOption.deleteMany({
        where: { projectId: session.projectId, subjectId },
      });
      await tx.subjectMarkingOption.createMany({
        data: rows.map((row, index) => ({
          projectId: session.projectId,
          subjectId,
          componentKey: row.key.trim().toUpperCase(),
          label: row.label.trim(),
          totalMark: row.total,
          passMark: row.pass,
          convertTo: row.convertTo,
          convertPass: row.convertPass,
          includeClassTest: row.includeClassTest,
          order: index,
        })),
      });
    });
    await auditTenant(session, "UPDATE", "SubjectComponents", subjectId, {
      count: rows.length,
    });
    revalidate(session.projectSlug, `subjects/${subjectId}`);
    return { success: "Assessment components saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveSubjectTeachers(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const subjectId = text(formData, "subjectId");
    const teacherIds = formData.getAll("teacherIds").map(String);

    await prisma.$transaction(async (tx) => {
      await tx.subjectTeacher.deleteMany({
        where: { projectId: session.projectId, subjectId },
      });
      if (teacherIds.length > 0) {
        await tx.subjectTeacher.createMany({
          data: teacherIds.map((teacherId) => ({
            projectId: session.projectId,
            subjectId,
            teacherId,
          })),
        });
      }
    });
    await auditTenant(session, "UPDATE", "SubjectTeachers", subjectId, {
      teacherIds,
    });
    revalidate(session.projectSlug, `subjects/${subjectId}`);
    return { success: "Teachers assigned." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveAssignment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "add");
    const classId = text(formData, "classId");
    const subjectId = text(formData, "subjectId");
    const houseId = optionalText(formData, "houseId");
    const group = optionalText(formData, "group");

    if (!classId || !subjectId) {
      return { error: "Class and subject are required." };
    }
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId, deletedAt: null },
    });
    if (!subject || subject.classId !== classId) {
      return { error: "The selected subject does not belong to that class." };
    }
    const created = await prisma.subjectAssignment.create({
      data: {
        projectId: session.projectId,
        classId,
        subjectId,
        houseId,
        group: group as
          | "COMMON"
          | "SCIENCE"
          | "HUMANITIES"
          | "BUSINESS_STUDIES"
          | null,
      },
    });
    await auditTenant(session, "CREATE", "SubjectAssignment", created.id, {
      classId,
      subjectId,
      houseId,
      group,
    });
    revalidate(session.projectSlug, "subject-assignments");
    return { success: "Subject assigned." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteAssignment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "delete");
    const id = text(formData, "id");
    await prisma.subjectAssignment.delete({ where: { id } });
    await auditTenant(session, "DELETE", "SubjectAssignment", id);
    revalidate(session.projectSlug, "subject-assignments");
    return { success: "Assignment removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export { ActionError };
