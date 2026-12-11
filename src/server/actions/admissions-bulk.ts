"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";
import { ensurePortalAccount } from "@/lib/accounts";
import { assertQuota } from "@/lib/quota";

function revalidate(slug: string, ...paths: string[]) {
  for (const path of paths) revalidatePath(`/t/${slug}/${path}`);
}

/** Locks or unlocks one application; a locked one cannot be edited. */
export async function toggleApplicantLock(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const id = text(formData, "id");
    const locked = text(formData, "locked") === "true";
    const applicant = await prisma.admissionApplicant.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      select: { id: true, campaignId: true },
    });
    if (!applicant) return { error: "Applicant not found." };
    await prisma.admissionApplicant.update({ where: { id }, data: { isLocked: locked } });
    await auditTenant(session, "LOCK", "AdmissionApplicant", id, { locked });
    revalidate(session.projectSlug, "admissions", `admissions/${applicant.campaignId}`);
    return { success: locked ? "Application locked." : "Application unlocked." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Locks or unlocks every application of a campaign, or of one status. */
export async function batchLockApplicants(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const campaignId = text(formData, "campaignId");
    const locked = text(formData, "locked") === "true";
    const status = text(formData, "status");
    if (!campaignId) return { error: "Choose a campaign." };
    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id: campaignId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    if (!campaign) return { error: "Campaign not found." };
    const updated = await prisma.admissionApplicant.updateMany({
      where: {
        projectId: session.projectId,
        campaignId,
        deletedAt: null,
        ...(status ? { status: status as never } : {}),
      },
      data: { isLocked: locked },
    });
    await auditTenant(session, "BATCH_LOCK", "AdmissionApplicant", campaignId, {
      locked,
      status: status || "ALL",
      updated: updated.count,
    });
    revalidate(session.projectSlug, "admissions", `admissions/${campaignId}`);
    return { success: `${locked ? "Locked" : "Unlocked"} ${updated.count} application(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** True when no student of the class already holds the roll. */
export async function rollInUse(
  projectId: string,
  classId: string,
  roll: number,
): Promise<boolean> {
  const student = await prisma.student.findFirst({
    where: { projectId, classId, roll, deletedAt: null },
    select: { id: true },
  });
  return Boolean(student);
}

/**
 * Enrols a student by hand, with a chosen section, roll and session, and
 * records the enrolment as an applicant of the campaign. Used for walk-ins
 * that never filled the public form.
 */
export async function newEnrol(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const campaignId = text(formData, "campaignId");
    const name = text(formData, "name");
    const mobile = text(formData, "mobile");
    const houseId = optionalText(formData, "houseId");
    const group = text(formData, "group") || "COMMON";
    const sessionName = optionalText(formData, "session");
    if (!campaignId || !name || !mobile) {
      return { error: "Campaign, name and mobile are required." };
    }
    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id: campaignId, projectId: session.projectId, deletedAt: null },
      include: { class: { include: { houses: { where: { deletedAt: null } } } } },
    });
    if (!campaign) return { error: "Campaign not found." };
    const house = houseId
      ? campaign.class.houses.find((row) => row.id === houseId)
      : campaign.class.houses[0];
    if (!house) return { error: "Choose a section; the class has one." };

    const wanted = int(formData, "roll", NaN);
    const roll = Number.isInteger(wanted) && wanted > 0 ? wanted : null;
    if (roll && (await rollInUse(session.projectId, campaign.classId, roll))) {
      return { error: `Roll ${roll} is already taken in ${campaign.class.name}.` };
    }
    await assertQuota(session.projectId, "students");

    const nextRoll = roll
      ? roll
      : ((
          await prisma.student.aggregate({
            where: { projectId: session.projectId, classId: campaign.classId },
            _max: { roll: true },
          })
        )._max.roll ?? 0) + 1;
    const year = new Date().getFullYear();
    let code = optionalText(formData, "studentCode");
    if (code) {
      const taken = await prisma.student.findFirst({
        where: { projectId: session.projectId, code },
        select: { id: true },
      });
      if (taken) return { error: `Student ID ${code} is already in use.` };
    } else {
      const count = await prisma.student.count({ where: { projectId: session.projectId } });
      for (let offset = 1; offset < 10000; offset += 1) {
        const candidate = `${year}${String(count + offset).padStart(4, "0")}`;
        const exists = await prisma.student.findFirst({
          where: { projectId: session.projectId, code: candidate },
          select: { id: true },
        });
        if (!exists) {
          code = candidate;
          break;
        }
      }
    }
    if (!code) return { error: "Could not make a student ID." };

    const guardianMobile = optionalText(formData, "guardianMobile");
    const created = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          projectId: session.projectId,
          code: code!,
          roll: nextRoll,
          classId: campaign.classId,
          houseId: house.id,
          group: group as never,
          session: sessionName,
          name,
          studentMobile: mobile,
          guardianMobile: guardianMobile ?? mobile,
        },
      });
      await tx.studentFeeAccount.create({
        data: { projectId: session.projectId, studentId: student.id },
      });
      await tx.admissionApplicant.create({
        data: {
          projectId: session.projectId,
          campaignId,
          name,
          mobile,
          guardianMobile: guardianMobile ?? mobile,
          className: campaign.classId,
          roll: nextRoll,
          studentCode: code!,
          status: "SYNCED",
          syncedStudentId: student.id,
          form: { enrolledBy: session.email, at: new Date().toISOString() },
        },
      });
      return student;
    });

    const account = await ensurePortalAccount(session.projectId, {
      id: created.id,
      name,
      code: code!,
      mobile: guardianMobile ?? mobile,
      role: "STUDENT",
    });
    await auditTenant(session, "NEW_ENROL", "AdmissionApplicant", campaignId, {
      studentId: created.id,
      code,
      roll: nextRoll,
    });
    revalidate(session.projectSlug, "admissions", `admissions/${campaignId}`, "students");
    return {
      success: `${name} enrolled as ${code} (roll ${nextRoll})${
        account.ok ? `. Portal login ${account.username}` : ""
      }.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Copies a campaign, its form and subjects, as an unpublished draft. */
export async function cloneCampaign(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "add");
    const id = text(formData, "id");
    const name = text(formData, "name");
    if (!id || !name) return { error: "Choose a campaign and give the copy a name." };
    const source = await prisma.admissionCampaign.findFirst({
      where: { id, projectId: session.projectId, deletedAt: null },
      include: { subjects: true },
    });
    if (!source) return { error: "Campaign not found." };
    const created = await prisma.admissionCampaign.create({
      data: {
        projectId: session.projectId,
        classId: source.classId,
        name,
        description: source.description,
        fee: source.fee,
        startDate: source.startDate,
        endDate: source.endDate,
        requiresValidation: source.requiresValidation,
        status: source.status,
        isPublished: false,
        formId: source.formId,
        subjects: {
          create: source.subjects.map((subject) => ({
            projectId: session.projectId,
            subjectId: subject.subjectId,
          })),
        },
      },
      select: { id: true },
    });
    await auditTenant(session, "CLONE", "AdmissionCampaign", created.id, {
      from: source.id,
      name,
    });
    revalidate(session.projectSlug, "admissions");
    return { success: `Copied “${source.name}” to “${name}”, unpublished.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Copies an admission form under a new name. */
export async function cloneAdmissionForm(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "add");
    const id = text(formData, "id");
    const name = text(formData, "name");
    if (!id || !name) return { error: "Choose a form and give the copy a name." };
    const source = await prisma.admissionForm.findFirst({
      where: { id, projectId: session.projectId },
    });
    if (!source) return { error: "Form not found." };
    await prisma.admissionForm.create({
      data: {
        projectId: session.projectId,
        name,
        config: source.config as never,
      },
    });
    await auditTenant(session, "CLONE", "AdmissionForm", id, { name });
    revalidate(session.projectSlug, "admissions/forms");
    return { success: `Copied the form as “${name}”.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Moves the students enrolled through a campaign to another class, section
 * and session. Applicants without an enrolled student are left alone.
 */
export async function transferAdmissionStudents(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const campaignId = text(formData, "campaignId");
    const targetClassId = text(formData, "targetClassId");
    const targetHouseId = optionalText(formData, "targetHouseId");
    const sessionName = optionalText(formData, "session");
    if (!campaignId || !targetClassId) {
      return { error: "Choose the campaign and the class to move to." };
    }
    const [campaign, targetClass] = await Promise.all([
      prisma.admissionCampaign.findFirst({
        where: { id: campaignId, projectId: session.projectId, deletedAt: null },
        select: { id: true, name: true },
      }),
      prisma.class.findFirst({
        where: { id: targetClassId, projectId: session.projectId, deletedAt: null },
        include: { houses: { where: { deletedAt: null }, orderBy: { order: "asc" } } },
      }),
    ]);
    if (!campaign) return { error: "Campaign not found." };
    if (!targetClass) return { error: "Target class not found." };
    const house = targetHouseId
      ? targetClass.houses.find((row) => row.id === targetHouseId)
      : targetClass.houses[0];
    if (!house) return { error: "The target class needs a section." };

    const applicants = await prisma.admissionApplicant.findMany({
      where: {
        projectId: session.projectId,
        campaignId,
        syncedStudentId: { not: null },
        deletedAt: null,
      },
      select: { id: true, syncedStudentId: true },
    });
    if (applicants.length === 0) {
      return { error: "No student has been enrolled through this campaign yet." };
    }
    const studentIds = applicants
      .map((row) => row.syncedStudentId)
      .filter((id): id is string => Boolean(id));

    // Rolls follow the target class: next after its highest.
    const highest = await prisma.student.aggregate({
      where: {
        projectId: session.projectId,
        classId: targetClass.id,
        deletedAt: null,
      },
      _max: { roll: true },
    });
    let nextRoll = (highest._max.roll ?? 0) + 1;
    const students = await prisma.student.findMany({
      where: { projectId: session.projectId, id: { in: studentIds } },
      orderBy: { roll: "asc" },
      select: { id: true, roll: true },
    });

    await prisma.$transaction(async (tx) => {
      for (const student of students) {
        await tx.student.update({
          where: { id: student.id },
          data: {
            classId: targetClass.id,
            houseId: house.id,
            roll: nextRoll,
            ...(sessionName ? { session: sessionName } : {}),
          },
        });
        await tx.admissionApplicant.updateMany({
          where: { projectId: session.projectId, syncedStudentId: student.id },
          data: { className: targetClass.id, roll: nextRoll },
        });
        nextRoll += 1;
      }
    });
    await auditTenant(session, "TRANSFER", "AdmissionCampaign", campaignId, {
      targetClassId,
      targetHouseId: house.id,
      students: students.length,
    });
    revalidate(session.projectSlug, "admissions", `admissions/${campaignId}`, "students");
    return {
      success: `Moved ${students.length} student(s) to ${targetClass.name} · ${house.name}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Saves the subjects offered by a campaign: a new applicant picks among them.
 * The list replaces what the campaign had.
 */
export async function saveCampaignSubjects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Admissions", "edit");
    const campaignId = text(formData, "campaignId");
    const subjectIds = [...new Set(formData.getAll("subjectIds").map(String).filter(Boolean))];
    const campaign = await prisma.admissionCampaign.findFirst({
      where: { id: campaignId, projectId: session.projectId, deletedAt: null },
      select: { id: true, classId: true },
    });
    if (!campaign) return { error: "Campaign not found." };
    if (subjectIds.length > 0) {
      const found = await prisma.subject.count({
        where: {
          projectId: session.projectId,
          classId: campaign.classId,
          deletedAt: null,
          id: { in: subjectIds },
        },
      });
      if (found !== subjectIds.length) {
        return { error: "Choose subjects of the campaign's class." };
      }
    }
    await prisma.$transaction(async (tx) => {
      await tx.admissionCampaignSubject.deleteMany({
        where: { projectId: session.projectId, campaignId },
      });
      if (subjectIds.length > 0) {
        await tx.admissionCampaignSubject.createMany({
          data: subjectIds.map((subjectId) => ({
            projectId: session.projectId,
            campaignId,
            subjectId,
          })),
        });
      }
    });
    await auditTenant(session, "SAVE_SUBJECTS", "AdmissionCampaign", campaignId, {
      subjects: subjectIds.length,
    });
    revalidate(session.projectSlug, "admissions", `admissions/${campaignId}`);
    return { success: `Saved ${subjectIds.length} subject(s) for the campaign.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
