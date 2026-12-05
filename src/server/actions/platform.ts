"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/passwords";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { isValidSlug } from "@/lib/tenant";
import { permissionRows } from "@/lib/permissions";
import {
  calculateSubscriptionInvoice,
  nextPeriodStart,
  type InvoiceLine,
} from "@/lib/invoices";

export type ActionState = { error?: string; success?: string } | null;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const num = (fd: FormData, key: string, fallback = NaN) => {
  const raw = text(fd, key);
  if (raw === "") return fallback;
  return Number(raw);
};
const dateFrom = (value: Date) => new Date(value);

async function audit(
  actorId: string,
  action: string,
  entity: string,
  entityId: string | null,
  meta?: Prisma.InputJsonValue,
) {
  await prisma.platformAuditLog.create({
    data: { actorId, action, entity, entityId, meta },
  });
}

function friendlyError(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return "That value is already in use. Choose a different one.";
    }
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

export async function createProject(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const name = text(formData, "name");
  const slug = text(formData, "slug").toLowerCase();
  const packageId = text(formData, "packageId");
  const studentQuota = num(formData, "studentQuota");
  const teacherQuota = num(formData, "teacherQuota");
  const adminName = text(formData, "adminName");
  const adminEmail = text(formData, "adminEmail").toLowerCase();
  const adminPassword = String(formData.get("adminPassword") ?? "");
  const status = text(formData, "status") === "TRIAL" ? "TRIAL" : "ACTIVE";
  const notes = text(formData, "notes");

  if (name.length < 2) return { error: "Project name is required." };
  if (!isValidSlug(slug)) {
    return {
      error:
        "Slug must be 2–32 lowercase letters, numbers or hyphens (not a reserved word).",
    };
  }
  if (!Number.isInteger(studentQuota) || studentQuota < 0) {
    return { error: "Student quota must be a non-negative whole number." };
  }
  if (!Number.isInteger(teacherQuota) || teacherQuota < 0) {
    return { error: "Teacher quota must be a non-negative whole number." };
  }
  if (!adminName) return { error: "The first admin's name is required." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) {
    return { error: "Enter a valid admin email address." };
  }
  const pwdProblem = passwordProblem(adminPassword);
  if (pwdProblem) return { error: pwdProblem };

  const pkg = await prisma.package.findUnique({ where: { id: packageId } });
  if (!pkg || !pkg.isActive) return { error: "Select an active package." };

  const now = new Date();
  const periodEnd = nextPeriodStart(now, pkg.billingCycle);
  const passwordHash = await hashPassword(adminPassword);

  let projectId: string;
  try {
    projectId = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          name,
          slug,
          status,
          notes: notes || null,
          trialEndsAt: status === "TRIAL" ? nextPeriodStart(now, "MONTHLY") : null,
          settings: {
            create: { orgName: name, email: adminEmail },
          },
        },
      });

      await tx.subscription.create({
        data: {
          projectId: project.id,
          packageId: pkg.id,
          status: "ACTIVE",
          studentQuota,
          teacherQuota,
          billingCycle: pkg.billingCycle,
          priceSnapshot: {
            basePrice: Number(pkg.basePrice),
            includedStudents: pkg.includedStudents,
            includedTeachers: pkg.includedTeachers,
            extraStudentPrice: Number(pkg.extraStudentPrice),
            extraTeacherPrice: Number(pkg.extraTeacherPrice),
          },
          startDate: now,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });

      await tx.user.create({
        data: {
          projectId: project.id,
          email: adminEmail,
          passwordHash,
          name: adminName,
          role: "ADMIN",
        },
      });

      await tx.rolePermission.createMany({
        data: permissionRows(project.id),
        skipDuplicates: true,
      });

      await tx.platformAuditLog.create({
        data: {
          actorId: session.sub,
          action: "CREATE",
          entity: "Project",
          entityId: project.id,
          meta: {
            name,
            slug,
            package: pkg.name,
            studentQuota,
            teacherQuota,
            firstAdmin: adminEmail,
          },
        },
      });

      return project.id;
    });
  } catch (error) {
    return { error: friendlyError(error) };
  }

  revalidatePath("/superadmin/projects");
  redirect(`/superadmin/projects/${projectId}`);
}

export async function updateProjectStatus(formData: FormData): Promise<void> {
  const session = await requirePlatformAdmin();
  const projectId = text(formData, "projectId");
  const status = text(formData, "status") as
    | "TRIAL"
    | "ACTIVE"
    | "SUSPENDED"
    | "ARCHIVED";
  if (!["TRIAL", "ACTIVE", "SUSPENDED", "ARCHIVED"].includes(status)) return;

  await prisma.project.update({
    where: { id: projectId },
    data: {
      status,
      archivedAt: status === "ARCHIVED" ? new Date() : null,
    },
  });
  await audit(session.sub, "UPDATE_STATUS", "Project", projectId, { status });
  revalidatePath("/superadmin/projects");
  revalidatePath(`/superadmin/projects/${projectId}`);
}

export async function updateSubscription(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const projectId = text(formData, "projectId");
  const packageId = text(formData, "packageId");
  const studentQuota = num(formData, "studentQuota");
  const teacherQuota = num(formData, "teacherQuota");
  const billingCycle = text(formData, "billingCycle") as "MONTHLY" | "YEARLY";

  if (!Number.isInteger(studentQuota) || studentQuota < 0) {
    return { error: "Student quota must be a non-negative whole number." };
  }
  if (!Number.isInteger(teacherQuota) || teacherQuota < 0) {
    return { error: "Teacher quota must be a non-negative whole number." };
  }
  if (!["MONTHLY", "YEARLY"].includes(billingCycle)) {
    return { error: "Invalid billing cycle." };
  }
  const pkg = await prisma.package.findUnique({ where: { id: packageId } });
  if (!pkg) return { error: "Package not found." };

  const subscription = await prisma.subscription.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  if (!subscription) return { error: "This project has no active subscription." };

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      packageId,
      studentQuota,
      teacherQuota,
      billingCycle,
      currentPeriodEnd: nextPeriodStart(subscription.currentPeriodStart, billingCycle),
      priceSnapshot: {
        basePrice: Number(pkg.basePrice),
        includedStudents: pkg.includedStudents,
        includedTeachers: pkg.includedTeachers,
        extraStudentPrice: Number(pkg.extraStudentPrice),
        extraTeacherPrice: Number(pkg.extraTeacherPrice),
      },
    },
  });
  await audit(session.sub, "UPDATE", "Subscription", subscription.id, {
    projectId,
    packageId,
    studentQuota,
    teacherQuota,
    billingCycle,
  });
  revalidatePath(`/superadmin/projects/${projectId}`);
  return { success: "Subscription updated." };
}

export async function createPackage(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const name = text(formData, "name");
  const description = text(formData, "description");
  const billingCycle = text(formData, "billingCycle") as "MONTHLY" | "YEARLY";
  const basePrice = num(formData, "basePrice");
  const includedStudents = num(formData, "includedStudents");
  const includedTeachers = num(formData, "includedTeachers");
  const extraStudentPrice = num(formData, "extraStudentPrice");
  const extraTeacherPrice = num(formData, "extraTeacherPrice");

  if (name.length < 2) return { error: "Package name is required." };
  if (!["MONTHLY", "YEARLY"].includes(billingCycle)) {
    return { error: "Invalid billing cycle." };
  }
  for (const [label, value] of [
    ["Base price", basePrice],
    ["Extra student price", extraStudentPrice],
    ["Extra teacher price", extraTeacherPrice],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      return { error: `${label} must be zero or greater.` };
    }
  }
  for (const [label, value] of [
    ["Included students", includedStudents],
    ["Included teachers", includedTeachers],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) {
      return { error: `${label} must be a non-negative whole number.` };
    }
  }

  try {
    const pkg = await prisma.package.create({
      data: {
        name,
        description: description || null,
        billingCycle,
        basePrice,
        includedStudents,
        includedTeachers,
        extraStudentPrice,
        extraTeacherPrice,
      },
    });
    await audit(session.sub, "CREATE", "Package", pkg.id, { name });
  } catch (error) {
    return { error: friendlyError(error) };
  }

  revalidatePath("/superadmin/packages");
  redirect("/superadmin/packages");
}

export async function updatePackage(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const id = text(formData, "id");
  const name = text(formData, "name");
  const description = text(formData, "description");
  const billingCycle = text(formData, "billingCycle") as "MONTHLY" | "YEARLY";
  const basePrice = num(formData, "basePrice");
  const includedStudents = num(formData, "includedStudents");
  const includedTeachers = num(formData, "includedTeachers");
  const extraStudentPrice = num(formData, "extraStudentPrice");
  const extraTeacherPrice = num(formData, "extraTeacherPrice");
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return { error: "Package name is required." };
  if (!["MONTHLY", "YEARLY"].includes(billingCycle)) {
    return { error: "Invalid billing cycle." };
  }
  if (![basePrice, extraStudentPrice, extraTeacherPrice].every((v) => Number.isFinite(v) && v >= 0)) {
    return { error: "Prices must be zero or greater." };
  }
  if (![includedStudents, includedTeachers].every((v) => Number.isInteger(v) && v >= 0)) {
    return { error: "Included seats must be non-negative whole numbers." };
  }

  try {
    await prisma.package.update({
      where: { id },
      data: {
        name,
        description: description || null,
        billingCycle,
        basePrice,
        includedStudents,
        includedTeachers,
        extraStudentPrice,
        extraTeacherPrice,
        isActive,
      },
    });
    await audit(session.sub, "UPDATE", "Package", id, { name });
  } catch (error) {
    return { error: friendlyError(error) };
  }

  revalidatePath("/superadmin/packages");
  redirect("/superadmin/packages");
}

export async function togglePackage(formData: FormData): Promise<void> {
  const session = await requirePlatformAdmin();
  const id = text(formData, "id");
  const isActive = text(formData, "isActive") === "true";
  await prisma.package.update({ where: { id }, data: { isActive } });
  await audit(session.sub, "TOGGLE", "Package", id, { isActive });
  revalidatePath("/superadmin/packages");
}

export async function generateInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const subscriptionId = text(formData, "subscriptionId");
  const discount = num(formData, "discount", 0);
  const dueDays = num(formData, "dueDays", 14);

  if (discount < 0) return { error: "Discount cannot be negative." };
  if (!Number.isInteger(dueDays) || dueDays < 0) {
    return { error: "Due days must be a non-negative whole number." };
  }

  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { package: true, project: true },
  });
  if (!subscription) return { error: "Subscription not found." };

  const duplicate = await prisma.invoice.findFirst({
    where: {
      subscriptionId,
      periodStart: subscription.currentPeriodStart,
      status: { not: "VOID" },
    },
  });
  if (duplicate) {
    return {
      error: `An invoice already exists for this billing period (${duplicate.number}).`,
    };
  }

  const calc = calculateSubscriptionInvoice(
    {
      basePrice: Number(subscription.package.basePrice),
      includedStudents: subscription.package.includedStudents,
      includedTeachers: subscription.package.includedTeachers,
      extraStudentPrice: Number(subscription.package.extraStudentPrice),
      extraTeacherPrice: Number(subscription.package.extraTeacherPrice),
    },
    {
      studentQuota: subscription.studentQuota,
      teacherQuota: subscription.teacherQuota,
    },
    discount,
  );

  const now = new Date();
  const count = await prisma.invoice.count();
  const number = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${String(count + 1).padStart(4, "0")}`;

  let invoiceId: string;
  try {
    const invoice = await prisma.invoice.create({
      data: {
        number,
        projectId: subscription.projectId,
        subscriptionId,
        issueDate: now,
        dueDate: new Date(now.getTime() + dueDays * 24 * 3600 * 1000),
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
        subtotal: calc.subtotal,
        discount: calc.discount,
        total: calc.total,
        status: "SENT",
        items: {
          create: calc.items.map((item: InvoiceLine) => ({
            kind: item.kind,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: item.amount,
          })),
        },
      },
    });
    invoiceId = invoice.id;
    await audit(session.sub, "CREATE", "Invoice", invoice.id, {
      number,
      projectId: subscription.projectId,
      total: calc.total,
    });
  } catch (error) {
    return { error: friendlyError(error) };
  }

  revalidatePath("/superadmin/invoices");
  redirect(`/superadmin/invoices/${invoiceId}`);
}

export async function recordPayment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const invoiceId = text(formData, "invoiceId");
  const amount = num(formData, "amount");
  const method = text(formData, "method") as
    | "CASH"
    | "BANK"
    | "BKASH"
    | "NAGAD"
    | "ROCKET"
    | "OTHER";
  const reference = text(formData, "reference");
  const notes = text(formData, "notes");

  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Payment amount must be greater than zero." };
  }
  if (!["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "OTHER"].includes(method)) {
    return { error: "Select a payment method." };
  }

  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.status === "VOID") return { error: "This invoice is void." };
  const balance = Number(invoice.total) - Number(invoice.amountPaid);
  if (amount > balance + 0.001) {
    return { error: `Payment exceeds the outstanding balance (${balance.toFixed(2)}).` };
  }

  const newPaid = Number(invoice.amountPaid) + amount;
  await prisma.$transaction(async (tx) => {
    await tx.paymentRecord.create({
      data: {
        invoiceId,
        amount,
        method,
        reference: reference || null,
        notes: notes || null,
        recordedById: session.sub,
      },
    });
    await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        amountPaid: newPaid,
        status: newPaid >= Number(invoice.total) ? "PAID" : "PARTIAL",
      },
    });
    await tx.platformAuditLog.create({
      data: {
        actorId: session.sub,
        action: "PAYMENT",
        entity: "Invoice",
        entityId: invoiceId,
        meta: { amount, method, reference },
      },
    });
  });

  revalidatePath("/superadmin/invoices");
  revalidatePath(`/superadmin/invoices/${invoiceId}`);
  return { success: "Payment recorded." };
}

export async function markInvoiceSent(formData: FormData): Promise<void> {
  const session = await requirePlatformAdmin();
  const invoiceId = text(formData, "invoiceId");
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { status: "SENT" },
  });
  await audit(session.sub, "MARK_SENT", "Invoice", invoiceId);
  revalidatePath(`/superadmin/invoices/${invoiceId}`);
}

export async function voidInvoice(formData: FormData): Promise<void> {
  const session = await requirePlatformAdmin();
  const invoiceId = text(formData, "invoiceId");
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { status: "VOID" },
  });
  await audit(session.sub, "VOID", "Invoice", invoiceId);
  revalidatePath(`/superadmin/invoices/${invoiceId}`);
}

export async function reviewQuotaRequest(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requirePlatformAdmin();
  const requestId = text(formData, "requestId");
  const decision = text(formData, "decision");
  const reviewNote = text(formData, "reviewNote");

  if (!["APPROVE", "REJECT"].includes(decision)) {
    return { error: "Invalid decision." };
  }

  const request = await prisma.quotaRequest.findUnique({
    where: { id: requestId },
  });
  if (!request) return { error: "Quota request not found." };
  if (request.status !== "PENDING") {
    return { error: "This request has already been reviewed." };
  }

  if (decision === "APPROVE") {
    const subscription = await prisma.subscription.findFirst({
      where: { projectId: request.projectId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    });
    if (!subscription) return { error: "No active subscription for this project." };

    await prisma.$transaction([
      prisma.subscription.update({
        where: { id: subscription.id },
        data:
          request.type === "STUDENTS"
            ? { studentQuota: request.requestedLimit }
            : { teacherQuota: request.requestedLimit },
      }),
      prisma.quotaRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          reviewedById: session.sub,
          reviewedAt: new Date(),
          reviewNote: reviewNote || null,
        },
      }),
      prisma.platformAuditLog.create({
        data: {
          actorId: session.sub,
          action: "APPROVE_QUOTA",
          entity: "QuotaRequest",
          entityId: requestId,
          meta: {
            projectId: request.projectId,
            type: request.type,
            newLimit: request.requestedLimit,
          },
        },
      }),
    ]);
  } else {
    await prisma.quotaRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        reviewedById: session.sub,
        reviewedAt: new Date(),
        reviewNote: reviewNote || null,
      },
    });
    await audit(session.sub, "REJECT_QUOTA", "QuotaRequest", requestId, {
      projectId: request.projectId,
      reviewNote,
    });
  }

  revalidatePath("/superadmin/quota-requests");
  revalidatePath(`/superadmin/projects/${request.projectId}`);
  redirect("/superadmin/quota-requests");
}

export async function createPlatformAdmin(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requirePlatformAdmin();
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name) return { error: "Name is required." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  const problem = passwordProblem(password);
  if (problem) return { error: problem };

  try {
    await prisma.platformAdmin.create({
      data: { name, email, passwordHash: await hashPassword(password) },
    });
  } catch (error) {
    return { error: friendlyError(error) };
  }
  revalidatePath("/superadmin/admins");
  return { success: "Platform admin created." };
}

export async function togglePlatformAdmin(formData: FormData): Promise<void> {
  const session = await requirePlatformAdmin();
  const id = text(formData, "id");
  const status = text(formData, "status") === "true";
  if (id === session.sub && !status) return; // never let an admin lock themselves out
  await prisma.platformAdmin.update({ where: { id }, data: { status } });
  revalidatePath("/superadmin/admins");
}

export { dateFrom };
