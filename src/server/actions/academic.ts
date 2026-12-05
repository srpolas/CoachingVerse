"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { GroupType, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canUser, getTenantSession } from "@/lib/auth/guards";
import {
  CLASS_TYPE_OPTIONS,
  GROUP_OPTIONS,
  groupLabel,
  defaultComponentRows,
  parseComponentRows,
  parseIdList,
  subjectGroups,
  type ComponentRow,
} from "@/lib/academic";
import {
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

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}

const ORDER_MODULES = {
  class: "Classes",
  house: "Classes",
  subject: "Subjects",
} as const;
type OrderEntity = keyof typeof ORDER_MODULES;

const LIST_PATHS: Record<OrderEntity, string> = {
  class: "classes",
  house: "houses",
  subject: "subjects",
};

const SHIFTS = ["MORNING", "DAY", "EVENING"];

// ───────────────────────── Classes ─────────────────────────

export async function saveClass(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Classes", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const classType = text(formData, "classType") || "NOT_ASSIGN";
    const autoAttendance = bool(formData, "autoAttendance");
    const idCardFileName = optionalText(formData, "idCardFileName");
    const numericalOrder = int(formData, "numericalOrder", NaN);
    const status = bool(formData, "status");

    if (!name) return { error: "Class name is required." };
    if (!Number.isInteger(numericalOrder)) {
      return { error: "Numerical order must be a whole number." };
    }
    if (!CLASS_TYPE_OPTIONS.some((option) => option.value === classType)) {
      return { error: "Invalid class type." };
    }

    const data = {
      name,
      classType: classType as "NOT_ASSIGN" | "INDIVIDUAL" | "COMMON",
      autoAttendance,
      idCardFileName,
      numericalOrder,
      status,
    };

    if (id) {
      await requireActionPermission(session, "Classes", "edit");
      const owned = await prisma.class.findFirst({
        where: { id, projectId: session.projectId },
        select: { id: true },
      });
      if (!owned) return { error: "Class not found." };
      await prisma.class.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "Class", id, { name });
    } else {
      const duplicate = await prisma.class.findFirst({
        where: { projectId: session.projectId, name },
        select: { deletedAt: true },
      });
      if (duplicate) {
        return {
          error: duplicate.deletedAt
            ? "A deleted class with this name exists. Restore it from Deleted data or choose another name."
            : "A class with this name already exists.",
        };
      }
      const created = await prisma.class.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "Class", created.id, { name });
    }
    revalidate(session.projectSlug, "classes");
    revalidate(session.projectSlug, "houses");
    return { success: "Class saved." };
  } catch (error) {
    return {
      error: isUniqueViolation(error)
        ? "A class with this name already exists."
        : errorMessage(error),
    };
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
    const owned = await prisma.class.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!owned) return { error: "Class not found." };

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
    await auditTenant(session, "DELETE", "Class", id, { name: owned.name });
    revalidate(session.projectSlug, "classes");
    revalidate(session.projectSlug, "houses");
    revalidate(session.projectSlug, "subjects");
    return { success: "Class deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ───────────────────────── Sections ─────────────────────────

/** Next free section code: `H` followed by a five-digit running number. */
async function nextHouseCode(projectId: string): Promise<string> {
  const count = await prisma.house.count({ where: { projectId } });
  for (let n = count + 1; n < count + 5000; n += 1) {
    const candidate = `H${String(n).padStart(5, "0")}`;
    const taken = await prisma.house.findFirst({
      where: { projectId, code: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
  return `H${Date.now()}`;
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
    const nickName = optionalText(formData, "nickName");
    const typedCode = optionalText(formData, "code");
    const classId = text(formData, "classId");
    const teacherId = optionalText(formData, "teacherId");
    const shift = text(formData, "shift") || "DAY";
    const order = int(formData, "order", NaN);
    const status = bool(formData, "status");

    if (!name) return { error: "Section name is required." };
    if (!classId) return { error: "Select a class." };
    if (!SHIFTS.includes(shift)) return { error: "Invalid shift." };
    if (!Number.isInteger(order)) {
      return { error: "Numerical order must be a whole number." };
    }
    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!cls) return { error: "Select a class." };
    if (teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: teacherId, projectId: session.projectId },
        select: { id: true },
      });
      if (!teacher) return { error: "Unknown section in-charge." };
    }

    let existing: { id: string; code: string } | null = null;
    if (id) {
      await requireActionPermission(session, "Classes", "edit");
      existing = await prisma.house.findFirst({
        where: { id, projectId: session.projectId },
        select: { id: true, code: true },
      });
      if (!existing) return { error: "Section not found." };
    }

    // A blank code means "generate one" on create and "keep the current one" on edit.
    const code = typedCode
      ? typedCode.toUpperCase()
      : (existing?.code ?? (await nextHouseCode(session.projectId)));
    const duplicateCode = await prisma.house.findFirst({
      where: {
        projectId: session.projectId,
        code,
        ...(id ? { id: { not: id } } : {}),
      },
      select: { deletedAt: true },
    });
    if (duplicateCode) {
      return {
        error: duplicateCode.deletedAt
          ? "A deleted section uses this code. Restore it from Deleted data or use another code."
          : "A section with this code already exists.",
      };
    }

    const data = {
      name,
      nickName,
      code,
      classId,
      teacherId,
      shift: shift as "MORNING" | "DAY" | "EVENING",
      order,
      status,
    };
    if (id) {
      await prisma.house.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "House", id, { name, code });
    } else {
      const created = await prisma.house.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "House", created.id, { name, code });
    }
    revalidate(session.projectSlug, "houses");
    return { success: "Section saved." };
  } catch (error) {
    return {
      error: isUniqueViolation(error)
        ? "A section with this code already exists."
        : errorMessage(error),
    };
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
    const owned = await prisma.house.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!owned) return { error: "Section not found." };
    const students = await prisma.student.count({
      where: { projectId: session.projectId, houseId: id, deletedAt: null },
    });
    if (students > 0) {
      return {
        error: `Cannot delete: ${students} student(s) are in this section.`,
      };
    }
    await prisma.house.update({ where: { id }, data: { deletedAt: new Date() } });
    await auditTenant(session, "DELETE", "House", id, { name: owned.name });
    revalidate(session.projectSlug, "houses");
    return { success: "Section deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ───────────── Lists: inline order and activate / deactivate ─────────────

/** Saves one row's numerical order from an inline list input. */
export async function saveOrder(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const entity = text(formData, "entity") as OrderEntity;
    if (!(entity in ORDER_MODULES)) return { error: "Unknown list." };
    await requireActionPermission(session, ORDER_MODULES[entity], "edit");

    const id = text(formData, "id");
    const order = int(formData, "order", NaN);
    if (!Number.isInteger(order)) {
      return { error: "Order must be a whole number." };
    }

    const where = { id, projectId: session.projectId };
    if (entity === "class") {
      const owned = await prisma.class.findFirst({ where, select: { id: true } });
      if (!owned) return { error: "Record not found." };
      await prisma.class.update({ where: { id }, data: { numericalOrder: order } });
    } else if (entity === "house") {
      const owned = await prisma.house.findFirst({ where, select: { id: true } });
      if (!owned) return { error: "Record not found." };
      await prisma.house.update({ where: { id }, data: { order } });
    } else {
      const owned = await prisma.subject.findFirst({ where, select: { id: true } });
      if (!owned) return { error: "Record not found." };
      await prisma.subject.update({ where: { id }, data: { numericalOrder: order } });
    }
    await auditTenant(session, "UPDATE", "Order", id, { entity, order });
    revalidate(session.projectSlug, LIST_PATHS[entity]);
    return { success: "Order updated." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Activates or deactivates a section or subject straight from its list. */
export async function setAcademicStatus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const entity = text(formData, "entity") as "house" | "subject";
    if (entity !== "house" && entity !== "subject") return { error: "Unknown record." };
    await requireActionPermission(
      session,
      entity === "house" ? "Classes" : "Subjects",
      "edit",
    );
    const id = text(formData, "id");
    const activate = bool(formData, "status");

    let label = "";
    if (entity === "house") {
      const house = await prisma.house.findFirst({
        where: { id, projectId: session.projectId, deletedAt: null },
        select: { name: true },
      });
      if (!house) return { error: "Section not found." };
      label = house.name;
      await prisma.house.update({ where: { id }, data: { status: activate } });
      revalidate(session.projectSlug, "houses");
    } else {
      const subject = await prisma.subject.findFirst({
        where: { id, projectId: session.projectId, deletedAt: null },
        select: { name: true },
      });
      if (!subject) return { error: "Subject not found." };
      label = subject.name;
      await prisma.subject.update({ where: { id }, data: { status: activate } });
      revalidate(session.projectSlug, "subjects");
      revalidate(session.projectSlug, `subjects/${id}`);
    }
    await auditTenant(session, "STATUS", entity, id, { status: activate });
    return {
      success: `${entity === "house" ? "Section" : "Subject"} '${label}' is now ${activate ? "active" : "inactive"}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ───────────────────────── Subjects ─────────────────────────

async function syncComponents(
  tx: Prisma.TransactionClient,
  projectId: string,
  subjectId: string,
  rows: ComponentRow[],
) {
  const existing = await tx.subjectMarkingOption.findMany({
    where: { projectId, subjectId },
    select: { id: true, componentKey: true },
  });
  const keep = new Set(rows.map((row) => row.key));
  const stale = existing.filter((row) => !keep.has(row.componentKey));
  if (stale.length > 0) {
    await tx.subjectMarkingOption.deleteMany({
      where: { id: { in: stale.map((row) => row.id) } },
    });
  }
  for (const [index, row] of rows.entries()) {
    const data = {
      label: row.label,
      totalMark: row.total,
      passMark: row.pass,
      convertTo: row.convertTo,
      convertPass: row.convertPass,
      includeClassTest: row.includeClassTest,
      status: row.active,
      order: index,
    };
    const match = existing.find((option) => option.componentKey === row.key);
    if (match) {
      await tx.subjectMarkingOption.update({ where: { id: match.id }, data });
    } else {
      await tx.subjectMarkingOption.create({
        data: { projectId, subjectId, componentKey: row.key, ...data },
      });
    }
  }
}

function componentData(projectId: string, subjectId: string, rows: ComponentRow[]) {
  return rows.map((row, index) => ({
    projectId,
    subjectId,
    componentKey: row.key,
    label: row.label,
    totalMark: row.total,
    passMark: row.pass,
    convertTo: row.convertTo,
    convertPass: row.convertPass,
    includeClassTest: row.includeClassTest,
    status: row.active,
    order: index,
  }));
}

/**
 * Creates or edits a subject. Besides the basic fields it carries the group
 * list, the teachers in charge and the assessment components, so one save
 * covers what the legacy form did. Lands on the subject page afterwards.
 */
export async function saveSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let target: string | null = null;
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "add");
    const id = optionalText(formData, "id");
    const classId = text(formData, "classId");
    const name = text(formData, "name");
    const code = optionalText(formData, "code");
    const groups = formData.getAll("groups").map(String);
    const bindSubjectId = optionalText(formData, "bindSubjectId");
    const improveAmount = decimal(formData, "improveAmount", 0);
    const numericalOrder = int(formData, "numericalOrder", NaN);
    const status = bool(formData, "status");
    const teacherIds = Array.from(
      new Set(formData.getAll("teacherIds").map(String)),
    );

    if (!name) return { error: "Subject name is required." };
    if (!Number.isInteger(numericalOrder)) {
      return { error: "Numerical order must be a whole number." };
    }
    if (!Number.isFinite(improveAmount) || improveAmount < 0) {
      return { error: "Improvement fee cannot be negative." };
    }
    if (groups.some((group) => !GROUP_OPTIONS.some((option) => option.value === group))) {
      return { error: "Invalid group." };
    }
    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!cls) return { error: "Select a class." };

    if (id) await requireActionPermission(session, "Subjects", "edit");
    if (id) {
      const owned = await prisma.subject.findFirst({
        where: { id, projectId: session.projectId },
        select: { id: true },
      });
      if (!owned) return { error: "Subject not found." };
    }

    const self = id ? { id: { not: id } } : {};
    const duplicateName = await prisma.subject.findFirst({
      where: { projectId: session.projectId, classId, name, ...self },
      select: { deletedAt: true },
    });
    if (duplicateName) {
      return {
        error: duplicateName.deletedAt
          ? "A deleted subject with this name exists in this class. Restore it from Deleted data or choose another name."
          : "A subject with this name already exists in this class.",
      };
    }
    if (code) {
      const duplicateCode = await prisma.subject.findFirst({
        where: {
          projectId: session.projectId,
          classId,
          code: { equals: code, mode: "insensitive" },
          ...self,
        },
        select: { deletedAt: true },
      });
      if (duplicateCode) {
        return {
          error: "A subject with this code already exists for the selected class.",
        };
      }
    }
    if (bindSubjectId && bindSubjectId === id) {
      return { error: "A subject cannot be bound to itself." };
    }
    if (bindSubjectId) {
      const bound = await prisma.subject.findFirst({
        where: {
          id: bindSubjectId,
          projectId: session.projectId,
          classId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!bound) {
        return { error: "The bound subject must be another subject of the same class." };
      }
    }

    const teachers =
      teacherIds.length > 0
        ? await prisma.teacher.findMany({
            where: { projectId: session.projectId, id: { in: teacherIds } },
            select: { id: true },
          })
        : [];

    const rawComponents = optionalText(formData, "components");
    let rows: ComponentRow[] | null = null;
    if (rawComponents !== null) {
      const parsed = parseComponentRows(rawComponents);
      if (!parsed.ok) return { error: parsed.error };
      rows = parsed.rows;
    }

    const groupList = groups.filter((group): group is GroupType =>
      GROUP_OPTIONS.some((option) => option.value === group),
    );
    const data = {
      classId,
      name,
      code,
      groups: groupList,
      group: (groupList[0] ?? "COMMON") as GroupType,
      bindSubjectId,
      improveAmount,
      numericalOrder,
      status,
    };
    const projectId = session.projectId;

    const subjectId = await prisma.$transaction(async (tx) => {
      const subjectId = id
        ? id
        : (
            await tx.subject.create({
              data: { projectId, ...data },
            })
          ).id;
      if (id) {
        await tx.subject.update({ where: { id }, data });
      }
      if (rows) {
        await syncComponents(tx, projectId, subjectId, rows);
      } else if (!id) {
        await tx.subjectMarkingOption.createMany({
          data: componentData(projectId, subjectId, defaultComponentRows()),
        });
      }
      await tx.subjectTeacher.deleteMany({ where: { projectId, subjectId } });
      if (teachers.length > 0) {
        await tx.subjectTeacher.createMany({
          data: teachers.map((teacher) => ({
            projectId,
            subjectId,
            teacherId: teacher.id,
          })),
          skipDuplicates: true,
        });
      }
      return subjectId;
    });

    await auditTenant(session, id ? "UPDATE" : "CREATE", "Subject", subjectId, {
      name,
      classId,
      groups: groupList,
      teachers: teachers.length,
      components: rows?.length ?? null,
    });
    revalidate(session.projectSlug, "subjects");
    revalidate(session.projectSlug, `subjects/${subjectId}`);
    target = `/t/${session.projectSlug}/subjects/${subjectId}`;
  } catch (error) {
    return {
      error: isUniqueViolation(error)
        ? "A subject with this name or code already exists in this class."
        : errorMessage(error),
    };
  }
  if (target) redirect(target);
  return { error: "Something went wrong." };
}

export async function deleteSubject(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "delete");
    const id = text(formData, "id");
    const owned = await prisma.subject.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!owned) return { error: "Subject not found." };
    const marks = await prisma.examMark.count({
      where: { projectId: session.projectId, subjectId: id },
    });
    if (marks > 0) {
      return { error: "Cannot delete: marks already exist for this subject." };
    }
    await prisma.$transaction([
      prisma.subject.update({ where: { id }, data: { deletedAt: new Date() } }),
      // The partner of a two-paper subject must not keep pointing at a deleted row.
      prisma.subject.updateMany({
        where: { projectId: session.projectId, bindSubjectId: id },
        data: { bindSubjectId: null },
      }),
    ]);
    await auditTenant(session, "DELETE", "Subject", id, { name: owned.name });
    revalidate(session.projectSlug, "subjects");
    return { success: "Subject deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveSubjectComponents(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "edit");
    const subjectId = text(formData, "subjectId");
    const parsed = parseComponentRows(text(formData, "components"));
    if (!parsed.ok) return { error: parsed.error };

    const owned = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId },
      select: { id: true },
    });
    if (!owned) return { error: "Subject not found." };

    await prisma.$transaction(async (tx) => {
      await syncComponents(tx, session.projectId, subjectId, parsed.rows);
    });
    await auditTenant(session, "UPDATE", "SubjectComponents", subjectId, {
      count: parsed.rows.length,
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
    const requested = Array.from(
      new Set(formData.getAll("teacherIds").map(String)),
    );
    const owned = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId },
      select: { id: true },
    });
    if (!owned) return { error: "Subject not found." };
    const teachers = await prisma.teacher.findMany({
      where: { projectId: session.projectId, id: { in: requested } },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.subjectTeacher.deleteMany({
        where: { projectId: session.projectId, subjectId },
      });
      if (teachers.length > 0) {
        await tx.subjectTeacher.createMany({
          data: teachers.map((teacher) => ({
            projectId: session.projectId,
            subjectId,
            teacherId: teacher.id,
          })),
        });
      }
    });
    await auditTenant(session, "UPDATE", "SubjectTeachers", subjectId, {
      teacherIds: teachers.map((teacher) => teacher.id),
    });
    revalidate(session.projectSlug, `subjects/${subjectId}`);
    revalidate(session.projectSlug, "marks");
    return { success: "Teachers assigned." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ───────────────── Subject cloning between classes ─────────────────

export type ClonePreviewSubject = {
  id: string;
  name: string;
  code: string;
  order: number;
  groups: string[];
  components: string[];
  boundName: string;
  teachers: string[];
  existsInTarget: boolean;
};

export type ClonePreview =
  | {
      ok: true;
      sourceClassName: string;
      targetClassName: string;
      sourceCount: number;
      targetCount: number;
      subjects: ClonePreviewSubject[];
    }
  | { ok: false; error: string };

function sameSubject(
  source: { name: string; code: string | null },
  target: { name: string; code: string | null },
): boolean {
  const name = source.name.trim().toLowerCase();
  const code = (source.code ?? "").trim().toLowerCase();
  return (
    target.name.trim().toLowerCase() === name ||
    (code !== "" &&
      (target.code ?? "").trim().toLowerCase() === code)
  );
}

/** What a clone would do, shown before the user confirms. */
export async function cloneSubjectPreview(
  sourceClassId: string,
  targetClassId: string | null,
): Promise<ClonePreview> {
  const session = await getTenantSession();
  if (!session || !(await canUser(session, "Subjects", "add"))) {
    return { ok: false, error: "You do not have permission to clone subjects." };
  }
  const sourceClass = await prisma.class.findFirst({
    where: {
      id: sourceClassId,
      projectId: session.projectId,
      deletedAt: null,
    },
    select: { name: true },
  });
  if (!sourceClass) return { ok: false, error: "Source class not found." };

  const targetClass = targetClassId
    ? await prisma.class.findFirst({
        where: {
          id: targetClassId,
          projectId: session.projectId,
          deletedAt: null,
        },
        select: { name: true },
      })
    : null;

  const [sourceSubjects, targetSubjects] = await Promise.all([
    prisma.subject.findMany({
      where: { projectId: session.projectId, classId: sourceClassId, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      include: {
        bindSubject: { select: { name: true } },
        markingOptions: { orderBy: { order: "asc" } },
        subjectTeachers: { include: { teacher: { select: { name: true } } } },
      },
    }),
    targetClass && targetClassId
      ? prisma.subject.findMany({
          where: { projectId: session.projectId, classId: targetClassId, deletedAt: null },
          select: { name: true, code: true },
        })
      : Promise.resolve([] as Array<{ name: string; code: string | null }>),
  ]);

  return {
    ok: true,
    sourceClassName: sourceClass.name,
    targetClassName: targetClass?.name ?? "",
    sourceCount: sourceSubjects.length,
    targetCount: targetSubjects.length,
    subjects: sourceSubjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      code: subject.code ?? "",
      order: subject.numericalOrder,
      groups: subjectGroups(subject)
        .filter((group) => group !== "COMMON")
        .map(groupLabel),
      components: subject.markingOptions.map((option) => option.label),
      boundName: subject.bindSubject?.name ?? "",
      teachers: subject.subjectTeachers
        .map((row) => row.teacher.name)
        .filter(Boolean),
      existsInTarget: targetSubjects.some((target) => sameSubject(subject, target)),
    })),
  };
}

export async function cloneSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Subjects", "add");
    const sourceClassId = text(formData, "sourceClassId");
    const targetClassId = text(formData, "targetClassId");
    const rawSelection = optionalText(formData, "subjectIds");
    const selected = parseIdList(rawSelection);
    const copyComponents = bool(formData, "copyComponents");
    const copyTeachers = bool(formData, "copyTeachers");
    const rebindSubjects = bool(formData, "rebindSubjects");
    const overwrite = text(formData, "conflictAction") === "overwrite";

    if (!sourceClassId || !targetClassId) {
      return { error: "Select both a source class and a target class." };
    }
    if (sourceClassId === targetClassId) {
      return { error: "Source class and target class cannot be the same." };
    }
    if (rawSelection !== null && selected.length === 0) {
      return { error: "Select at least one subject to clone." };
    }

    const projectId = session.projectId;
    const [sourceClass, targetClass] = await Promise.all([
      prisma.class.findFirst({
        where: { id: sourceClassId, projectId, deletedAt: null },
        select: { name: true },
      }),
      prisma.class.findFirst({
        where: { id: targetClassId, projectId, deletedAt: null },
        select: { name: true },
      }),
    ]);
    if (!sourceClass) return { error: "Source class was not found." };
    if (!targetClass) return { error: "Target class was not found." };

    const chosen = (
      await prisma.subject.findMany({
        where: { projectId, classId: sourceClassId, deletedAt: null },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        include: {
          markingOptions: { orderBy: { order: "asc" } },
          subjectTeachers: true,
        },
      })
    ).filter(
      (subject) =>
        rawSelection === null || selected.includes(subject.id),
    );
    if (chosen.length === 0) {
      return { error: `No subjects found to clone in '${sourceClass.name}'.` };
    }

    const targetSubjects = await prisma.subject.findMany({
      where: { projectId, classId: targetClassId, deletedAt: null },
    });

    const touched: string[] = [];
    const counts = await prisma.$transaction(
      async (tx) => {
        const idMap = new Map<string, string>();
        let cloned = 0;
        let updated = 0;
        let skipped = 0;

        for (const source of chosen) {
          const existing = targetSubjects.find((target) =>
            sameSubject(source, target),
          );
          const shared = {
            name: source.name,
            code: source.code,
            groups: source.groups,
            group: source.group,
            improveAmount: source.improveAmount,
            numericalOrder: source.numericalOrder,
            status: source.status,
          };
          const componentRows: ComponentRow[] = source.markingOptions.map(
            (option) => ({
              key: option.componentKey,
              label: option.label,
              total: Number(option.totalMark),
              pass: Number(option.passMark),
              convertTo:
                option.convertTo === null ? null : Number(option.convertTo),
              convertPass:
                option.convertPass === null ? null : Number(option.convertPass),
              includeClassTest: option.includeClassTest,
              active: option.status,
            }),
          );
          const teacherIds = source.subjectTeachers.map((row) => row.teacherId);

          if (existing) {
            idMap.set(source.id, existing.id);
            if (!overwrite) {
              skipped += 1;
              continue;
            }
            await tx.subject.update({ where: { id: existing.id }, data: shared });
            if (copyComponents) {
              await tx.subjectMarkingOption.deleteMany({
                where: { projectId, subjectId: existing.id },
              });
              if (componentRows.length > 0) {
                await tx.subjectMarkingOption.createMany({
                  data: componentData(projectId, existing.id, componentRows),
                });
              }
            }
            if (copyTeachers) {
              await tx.subjectTeacher.deleteMany({
                where: { projectId, subjectId: existing.id },
              });
              if (teacherIds.length > 0) {
                await tx.subjectTeacher.createMany({
                  data: teacherIds.map((teacherId) => ({
                    projectId,
                    subjectId: existing.id,
                    teacherId,
                  })),
                  skipDuplicates: true,
                });
              }
            }
            updated += 1;
            touched.push(existing.id);
            continue;
          }

          const created = await tx.subject.create({
            data: { projectId, classId: targetClassId, ...shared },
          });
          idMap.set(source.id, created.id);
          if (copyComponents && componentRows.length > 0) {
            await tx.subjectMarkingOption.createMany({
              data: componentData(projectId, created.id, componentRows),
            });
          }
          if (copyTeachers && teacherIds.length > 0) {
            await tx.subjectTeacher.createMany({
              data: teacherIds.map((teacherId) => ({
                projectId,
                subjectId: created.id,
                teacherId,
              })),
              skipDuplicates: true,
            });
          }
          cloned += 1;
          touched.push(created.id);
        }

        // Pass 2: re-link two-paper subjects inside the target class.
        if (rebindSubjects) {
          for (const source of chosen) {
            if (!source.bindSubjectId) continue;
            const boundTarget = idMap.get(source.bindSubjectId);
            const subjectTarget = idMap.get(source.id);
            if (!boundTarget || !subjectTarget || boundTarget === subjectTarget) {
              continue;
            }
            const current = targetSubjects.find((row) => row.id === subjectTarget);
            if (current?.bindSubjectId === boundTarget) continue;
            await tx.subject.update({
              where: { id: subjectTarget },
              data: { bindSubjectId: boundTarget },
            });
          }
        }
        return { cloned, updated, skipped };
      },
      { timeout: 60_000 },
    );

    await auditTenant(session, "CLONE", "Subject", targetClassId, {
      sourceClassId,
      ...counts,
      copyComponents,
      copyTeachers,
      rebindSubjects,
      overwrite,
    });
    revalidate(session.projectSlug, "subjects");
    for (const id of touched) revalidate(session.projectSlug, `subjects/${id}`);

    let message = `Cloned ${counts.cloned} subject(s) from '${sourceClass.name}' to '${targetClass.name}'.`;
    if (counts.updated > 0) message += ` Updated: ${counts.updated}.`;
    if (counts.skipped > 0) {
      message += ` Skipped (already exist): ${counts.skipped}.`;
    }
    return { success: message };
  } catch (error) {
    return {
      error: isUniqueViolation(error)
        ? "The clone was stopped: overwriting would create a duplicate name or code in the target class."
        : errorMessage(error),
    };
  }
}

// ───────────────────── Subject assignments ─────────────────────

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
    if (group && !["COMMON", "SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"].includes(group)) {
      return { error: "Invalid group." };
    }
    const subject = await prisma.subject.findFirst({
      where: { id: subjectId, projectId: session.projectId, deletedAt: null },
      select: { classId: true },
    });
    if (!subject || subject.classId !== classId) {
      return { error: "The selected subject does not belong to that class." };
    }
    if (houseId) {
      const house = await prisma.house.findFirst({
        where: { id: houseId, projectId: session.projectId, classId, deletedAt: null },
        select: { id: true },
      });
      if (!house) return { error: "The selected section does not belong to that class." };
    }
    const created = await prisma.subjectAssignment.create({
      data: {
        projectId: session.projectId,
        classId,
        subjectId,
        houseId,
        group: group as GroupType | null,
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
    return {
      error: isUniqueViolation(error)
        ? "That subject is already assigned to this class, section and group."
        : errorMessage(error),
    };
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
    const result = await prisma.subjectAssignment.deleteMany({
      where: { id, projectId: session.projectId },
    });
    if (result.count === 0) return { error: "Assignment not found." };
    await auditTenant(session, "DELETE", "SubjectAssignment", id);
    revalidate(session.projectSlug, "subject-assignments");
    return { success: "Assignment removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
