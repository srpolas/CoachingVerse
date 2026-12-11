"use server";

import { revalidatePath } from "next/cache";
import type { GroupType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { entryClosedReason } from "@/lib/exam-entry";
import { classTestStudents, normalizeTime } from "@/lib/class-tests";
import { assertTeacherOwnsSubject } from "@/lib/marks-access";
import {
  auditTenant,
  dateOnly,
  decimal,
  errorMessage,
  optionalText,
  requireActionPermission,
  requireActionSession,
  tenantOwns,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, path: string) {
  revalidatePath(`/t/${slug}/${path}`);
}

type ClassTestRefs = {
  classId: string;
  houseId: string | null;
  mainExamId: string | null;
  subjectId: string;
};

const GROUPS = ["COMMON", "SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"];

/** Checks that a class test's class, section, subject and exam go together. */
async function classTestReferenceProblem(
  projectId: string,
  refs: ClassTestRefs,
): Promise<string | null> {
  const testClass = await prisma.class.findFirst({
    where: { id: refs.classId, projectId, deletedAt: null },
    select: { id: true },
  });
  if (!testClass) return "Select a class.";

  const testSubject = await prisma.subject.findFirst({
    where: {
      id: refs.subjectId,
      projectId,
      classId: refs.classId,
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!testSubject) {
    return "The subject does not belong to the selected class.";
  }

  if (refs.houseId) {
    const house = await prisma.house.findFirst({
      where: { id: refs.houseId, projectId, classId: refs.classId },
      select: { id: true },
    });
    if (!house) {
      return "The section does not belong to the selected class.";
    }
  }

  if (refs.mainExamId) {
    const mainExam = await prisma.exam.findFirst({
      where: {
        id: refs.mainExamId,
        projectId,
        classId: refs.classId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!mainExam) {
      return "The main exam does not belong to the selected class.";
    }
  }
  return null;
}

export async function saveClassTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "add");
    const id = optionalText(formData, "id");
    const refs: ClassTestRefs = {
      classId: text(formData, "classId"),
      houseId: optionalText(formData, "houseId"),
      mainExamId: optionalText(formData, "mainExamId"),
      subjectId: text(formData, "subjectId"),
    };
    const testName = text(formData, "testName");
    const fullMark = decimal(formData, "fullMark", 20);
    const passMark = decimal(formData, "passMark", 8);
    const group = text(formData, "group");

    if (!refs.classId || !refs.subjectId) {
      return { error: "Class and subject are required." };
    }
    if (!testName) return { error: "Test name is required." };
    if (!Number.isFinite(fullMark) || fullMark <= 0) {
      return { error: "Full mark must be greater than zero." };
    }
    if (!Number.isFinite(passMark) || passMark < 0 || passMark > fullMark) {
      return { error: "Pass mark must be between zero and the full mark." };
    }
    if (!GROUPS.includes(group)) return { error: "Select a group." };
    const referenceProblem = await classTestReferenceProblem(
      session.projectId,
      refs,
    );
    if (referenceProblem) return { error: referenceProblem };

    const teacherIds = [
      ...new Set(formData.getAll("teacherIds").map(String).filter(Boolean)),
    ].slice(0, 50);
    if (teacherIds.length > 0) {
      const found = await prisma.teacher.count({
        where: {
          projectId: session.projectId,
          deletedAt: null,
          id: { in: teacherIds },
        },
      });
      if (found !== teacherIds.length) {
        return { error: "Select teachers of this institution." };
      }
    }

    const data = {
      mainExamId: refs.mainExamId,
      classId: refs.classId,
      houseId: refs.houseId,
      subjectId: refs.subjectId,
      testName,
      testDate: dateOnly(formData, "testDate"),
      fullMark,
      passMark,
      group: group === "COMMON" ? null : (group as GroupType),
      roomNo: optionalText(formData, "roomNo"),
      startTime: normalizeTime(text(formData, "startTime")),
      endTime: normalizeTime(text(formData, "endTime")),
      teacherId: teacherIds[0] ?? null,
      teacherIds: teacherIds.length > 0 ? teacherIds : undefined,
    };

    if (id) {
      await requireActionPermission(session, "ClassTestExams", "edit");
      const current = await prisma.classTestExam.findFirst({
        where: { id, projectId: session.projectId, deletedAt: null },
        select: {
          classId: true,
          subjectId: true,
          teacherIds: true,
          _count: { select: { marks: true } },
        },
      });
      if (!current) return { error: "Class test not found." };
      // Marks already recorded belong to the class and subject of the test.
      if (
        current._count.marks > 0 &&
        (current.classId !== refs.classId ||
          current.subjectId !== refs.subjectId)
      ) {
        return {
          error:
            "This test already has marks, so its class and subject cannot be changed. Clear the marks first.",
        };
      }
      await prisma.classTestExam.update({
        where: { id },
        data: {
          ...data,
          // Removing every teacher clears the list as well.
          teacherIds: data.teacherIds ?? (current.teacherIds ? [] : undefined),
        },
      });
      await auditTenant(session, "UPDATE", "ClassTestExam", id, { testName });
      revalidate(session.projectSlug, "class-tests");
      revalidate(session.projectSlug, `class-tests/${id}`);
      return { success: "Class test saved." };
    }

    const created = await prisma.classTestExam.create({
      data: { projectId: session.projectId, ...data },
    });
    await auditTenant(session, "CREATE", "ClassTestExam", created.id, {
      testName,
    });
    revalidate(session.projectSlug, "class-tests");
    return { success: `Class test created (${testName}).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteClassTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.classTestExam, id, session.projectId))) {
      return { error: "Class test not found." };
    }
    await prisma.classTestExam.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await auditTenant(session, "DELETE", "ClassTestExam", id);
    revalidate(session.projectSlug, "class-tests");
    return { success: "Class test deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Enables or disables a class test. A disabled test takes no marks. */
export async function setClassTestStatus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestExams", "edit");
    const id = text(formData, "id");
    const status = text(formData, "status") === "true";
    const changed = await prisma.classTestExam.updateMany({
      where: { id, projectId: session.projectId, deletedAt: null },
      data: { status },
    });
    // An id from another institution changes nothing.
    if (changed.count === 0) return { error: "Class test not found." };
    await auditTenant(session, "STATUS", "ClassTestExam", id, { status });
    revalidate(session.projectSlug, "class-tests");
    return { success: status ? "Class test enabled." : "Class test disabled." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Removes every mark of one class test. The test itself stays. */
export async function deleteClassTestMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestMarks", "delete");
    const id = text(formData, "id");
    const test = await prisma.classTestExam.findFirst({
      where: { id, projectId: session.projectId },
      select: { id: true, testName: true },
    });
    if (!test) return { error: "Class test not found." };
    const removed = await prisma.classTestMark.deleteMany({
      where: { projectId: session.projectId, classTestExamId: test.id },
    });
    if (removed.count === 0) {
      return { error: "There are no marks to delete." };
    }
    await auditTenant(session, "DELETE_MARKS", "ClassTestExam", test.id, {
      removed: removed.count,
    });
    revalidate(session.projectSlug, "class-tests");
    revalidate(session.projectSlug, `class-tests/${test.id}`);
    return {
      success: `Deleted ${removed.count} mark(s) of ${test.testName}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveClassTestMarks(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "ClassTestMarks", "edit");
    const classTestExamId = text(formData, "classTestExamId");
    const raw = text(formData, "rows");

    let rows: Array<{
      studentId: string;
      marks: number | null;
      isAbsent?: boolean;
    }>;
    try {
      rows = JSON.parse(raw);
    } catch {
      return { error: "Could not read the mark sheet." };
    }
    if (!Array.isArray(rows)) return { error: "Invalid mark data." };

    const test = await prisma.classTestExam.findFirst({
      where: {
        id: classTestExamId,
        projectId: session.projectId,
        deletedAt: null,
      },
    });
    if (!test) return { error: "Class test not found." };
    if (!test.status) return { error: "This class test is disabled." };
    const deniedTest = await assertTeacherOwnsSubject(session, test.subjectId);
    if (deniedTest) return { error: deniedTest };
    // A test that feeds an exam follows that exam's lock and deadline.
    if (test.mainExamId) {
      const mainExam = await prisma.exam.findFirst({
        where: { id: test.mainExamId, projectId: session.projectId },
        select: { closeDate: true, classTestEntryDisabled: true },
      });
      if (mainExam) {
        const closedFor = entryClosedReason(
          {
            entryDisabled: mainExam.classTestEntryDisabled,
            closeDate: mainExam.closeDate,
          },
          session.role,
        );
        if (closedFor) return { error: closedFor };
      }
    }

    // Only students the test is taken by receive marks.
    const roster = await classTestStudents(session.projectId, test);
    const valid = new Set(roster.map((student) => student.id));
    let saved = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (!valid.has(row.studentId)) continue;
        const rawMarks = row.marks == null ? NaN : Number(row.marks);
        const marks = Number.isFinite(rawMarks)
          ? Math.min(Math.max(rawMarks, 0), Number(test.fullMark))
          : null;
        if (marks == null && !row.isAbsent) {
          await tx.classTestMark.deleteMany({
            where: {
              projectId: session.projectId,
              classTestExamId,
              studentId: row.studentId,
            },
          });
          continue;
        }
        await tx.classTestMark.upsert({
          where: {
            projectId_classTestExamId_studentId: {
              projectId: session.projectId,
              classTestExamId,
              studentId: row.studentId,
            },
          },
          create: {
            projectId: session.projectId,
            classTestExamId,
            studentId: row.studentId,
            marks: marks ?? 0,
            isAbsent: Boolean(row.isAbsent),
          },
          update: {
            marks: marks ?? 0,
            isAbsent: Boolean(row.isAbsent),
          },
        });
        saved += 1;
      }
    });
    await auditTenant(session, "SAVE_MARKS", "ClassTestMark", classTestExamId, {
      saved,
    });
    revalidate(session.projectSlug, "class-tests");
    return { success: `Saved ${saved} mark(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
