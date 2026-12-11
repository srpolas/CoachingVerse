"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  bool,
  decimal,
  errorMessage,
  int,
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

export async function saveFeeItem(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const defaultAmount = decimal(formData, "defaultAmount");
    if (!name) return { error: "Fee item name is required." };
    if (!Number.isFinite(defaultAmount) || defaultAmount < 0) {
      return { error: "Default amount must be zero or greater." };
    }
    const data = {
      name,
      defaultAmount,
      category: optionalText(formData, "category"),
      order: int(formData, "order", 0),
      isActive: bool(formData, "isActive"),
    };
    if (id) {
      await requireActionPermission(session, "PayPanel", "edit");
      if (!(await tenantOwns(prisma.feeItem, id, session.projectId))) {
        return { error: "Fee item not found." };
      }
      await prisma.feeItem.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "FeeItem", id, { name });
    } else {
      const created = await prisma.feeItem.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "FeeItem", created.id, { name });
    }
    revalidate(session.projectSlug, "fees/items");
    return { success: "Fee item saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteFeeItem(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.feeItem, id, session.projectId))) {
      return { error: "Fee item not found." };
    }
    await prisma.feeItem.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await auditTenant(session, "DELETE", "FeeItem", id);
    revalidate(session.projectSlug, "fees/items");
    return { success: "Fee item deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function saveFeePackage(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const id = optionalText(formData, "id");
    const name = text(formData, "name");
    const classId = optionalText(formData, "classId");
    const amount = decimal(formData, "amount");
    if (!name) return { error: "Package name is required." };
    if (!Number.isFinite(amount) || amount < 0) {
      return { error: "Package amount must be zero or greater." };
    }
    if (classId) {
      const feeClass = await prisma.class.findFirst({
        where: { id: classId, projectId: session.projectId, deletedAt: null },
        select: { id: true },
      });
      if (!feeClass) return { error: "Select a class." };
    }
    const data = {
      name,
      classId,
      amount,
      isActive: bool(formData, "isActive"),
    };
    if (id) {
      await requireActionPermission(session, "PayPanel", "edit");
      if (!(await tenantOwns(prisma.feePackage, id, session.projectId))) {
        return { error: "Fee package not found." };
      }
      await prisma.feePackage.update({ where: { id }, data });
      await auditTenant(session, "UPDATE", "FeePackage", id, { name, amount });
    } else {
      const created = await prisma.feePackage.create({
        data: { projectId: session.projectId, ...data },
      });
      await auditTenant(session, "CREATE", "FeePackage", created.id, {
        name,
        amount,
      });
    }
    revalidate(session.projectSlug, "fees/packages");
    return { success: "Fee package saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteFeePackage(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "delete");
    const id = text(formData, "id");
    if (!(await tenantOwns(prisma.feePackage, id, session.projectId))) {
      return { error: "Fee package not found." };
    }
    await prisma.feePackage.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await auditTenant(session, "DELETE", "FeePackage", id);
    revalidate(session.projectSlug, "fees/packages");
    return { success: "Fee package deleted." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function assignFeePackage(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const studentId = text(formData, "studentId");
    const packageId = text(formData, "packageId");
    if (!studentId || !packageId) {
      return { error: "Select a student and a package." };
    }
    const [student, pkg] = await Promise.all([
      prisma.student.findFirst({
        where: { id: studentId, projectId: session.projectId, deletedAt: null },
      }),
      prisma.feePackage.findFirst({
        where: { id: packageId, projectId: session.projectId, deletedAt: null },
      }),
    ]);
    if (!student) return { error: "Student not found." };
    if (!pkg) return { error: "Fee package not found." };

    await prisma.studentFeeAccount.upsert({
      where: { studentId },
      create: {
        projectId: session.projectId,
        studentId,
        packageId,
      },
      update: { packageId },
    });
    await auditTenant(session, "ASSIGN", "StudentFeeAccount", studentId, {
      packageId,
      packageName: pkg.name,
    });
    revalidate(session.projectSlug, "fees/accounts");
    return { success: `Package assigned to ${student.name}.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function toggleFeeLock(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const studentId = text(formData, "studentId");
    const locked = text(formData, "locked") === "true";
    const account = await prisma.studentFeeAccount.findFirst({
      where: { studentId, projectId: session.projectId },
      select: { id: true },
    });
    if (!account) return { error: "The student has no fee account yet." };
    await prisma.studentFeeAccount.update({
      where: { studentId },
      data: { isLocked: locked },
    });
    await auditTenant(session, "LOCK", "StudentFeeAccount", studentId, { locked });
    revalidate(session.projectSlug, "fees/accounts");
    return { success: locked ? "Account locked." : "Account unlocked." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function generateClassBills(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const classId = text(formData, "classId");
    const year = int(formData, "year");
    const month = int(formData, "month");
    const billDateRaw = optionalText(formData, "billDate");
    if (!classId) return { error: "Select a class." };
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return { error: "Enter a valid year." };
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { error: "Month must be between 1 and 12." };
    }
    const billDate = billDateRaw ? new Date(billDateRaw) : new Date();

    const students = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId,
        status: "ACTIVE",
        deletedAt: null,
      },
      include: {
        feeAccount: { include: { package: true } },
      },
      orderBy: { roll: "asc" },
    });
    const fallbackPackage = await prisma.feePackage.findFirst({
      where: {
        projectId: session.projectId,
        isActive: true,
        deletedAt: null,
        OR: [{ classId }, { classId: null }],
      },
      orderBy: { classId: "desc" },
    });
    if (!fallbackPackage) {
      return { error: "Create an active fee package first." };
    }

    const count = await prisma.feeInvoice.count({
      where: { projectId: session.projectId },
    });
    let created = 0;
    let skipped = 0;
    let seq = count;

    await prisma.$transaction(async (tx) => {
      for (const student of students) {
        const pkg = student.feeAccount?.package ?? fallbackPackage;
        const amount = Number(pkg.amount);
        if (amount <= 0) {
          skipped += 1;
          continue;
        }
        const existing = await tx.feeInvoice.findFirst({
          where: {
            projectId: session.projectId,
            studentId: student.id,
            year,
            month,
            type: "MONTHLY",
          },
        });
        if (existing) {
          skipped += 1;
          continue;
        }
        seq += 1;
        const invoice = await tx.feeInvoice.create({
          data: {
            projectId: session.projectId,
            number: `FY-${year}${String(month).padStart(2, "0")}-${String(seq).padStart(5, "0")}`,
            studentId: student.id,
            classId,
            amount,
            amountPaid: 0,
            billDate,
            year,
            month,
            type: "MONTHLY",
            status: "DUE",
            items: {
              create: [
                {
                  projectId: session.projectId,
                  description: `${pkg.name} — ${month}/${year}`,
                  amount,
                },
              ],
            },
          },
        });
        await tx.feeTransaction.create({
          data: {
            projectId: session.projectId,
            invoiceId: invoice.id,
            studentId: student.id,
            type: "DEBIT",
            amount,
            date: billDate,
            remarks: `Monthly bill ${month}/${year}`,
          },
        });
        const account = student.feeAccount;
        if (account) {
          await tx.studentFeeAccount.update({
            where: { studentId: student.id },
            data: {
              balance: Number(account.balance) + amount,
              status: "DUE",
            },
          });
        } else {
          await tx.studentFeeAccount.create({
            data: {
              projectId: session.projectId,
              studentId: student.id,
              packageId: pkg.id,
              balance: amount,
              status: "DUE",
            },
          });
        }
        created += 1;
      }
    });

    await auditTenant(session, "GENERATE_BILLS", "FeeInvoice", classId, {
      year,
      month,
      created,
      skipped,
    });
    revalidate(session.projectSlug, "fees/bills");
    revalidate(session.projectSlug, "fees/accounts");
    return {
      success: `Generated ${created} bill(s); skipped ${skipped} (already billed or no amount).`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function recordFeePayment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const invoiceId = text(formData, "invoiceId");
    const amount = decimal(formData, "amount");
    const method = text(formData, "method");
    const reference = optionalText(formData, "reference");
    const remarks = optionalText(formData, "remarks");

    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Payment amount must be greater than zero." };
    }
    const invoice = await prisma.feeInvoice.findFirst({
      where: { id: invoiceId, projectId: session.projectId },
      include: { student: { select: { name: true } } },
    });
    if (!invoice) return { error: "Invoice not found." };
    if (invoice.status === "VOID") return { error: "This invoice is void." };
    const account = await prisma.studentFeeAccount.findFirst({
      where: { projectId: session.projectId, studentId: invoice.studentId },
      select: { isLocked: true },
    });
    if (account?.isLocked) {
      return {
        error:
          "This student's fee account is locked. Unlock it before recording a payment.",
      };
    }

    const balance = Number(invoice.amount) - Number(invoice.amountPaid);
    if (amount > balance + 0.001) {
      return { error: `Payment exceeds the invoice balance (${balance.toFixed(2)}).` };
    }

    const newPaid = Number(invoice.amountPaid) + amount;
    await prisma.$transaction(async (tx) => {
      await tx.feeTransaction.create({
        data: {
          projectId: session.projectId,
          invoiceId,
          studentId: invoice.studentId,
          type: "CREDIT",
          amount,
          method,
          reference,
          remarks,
        },
      });
      await tx.feeInvoice.update({
        where: { id: invoiceId },
        data: {
          amountPaid: newPaid,
          status: newPaid >= Number(invoice.amount) ? "PAID" : "PARTIAL",
        },
      });
      const account = await tx.studentFeeAccount.findUnique({
        where: { studentId: invoice.studentId },
      });
      if (account) {
        const nextBalance = Math.max(0, Number(account.balance) - amount);
        await tx.studentFeeAccount.update({
          where: { studentId: invoice.studentId },
          data: {
            balance: nextBalance,
            status: nextBalance <= 0 ? "PAID" : "PARTIAL",
          },
        });
      }
    });

    await auditTenant(session, "PAYMENT", "FeeInvoice", invoiceId, {
      amount,
      method,
    });
    revalidate(session.projectSlug, "fees/bills");
    revalidate(session.projectSlug, `fees/bills/${invoiceId}`);
    revalidate(session.projectSlug, "fees/payments");
    return { success: `Payment recorded for ${invoice.student.name}.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function applyFeeWaiver(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const invoiceId = text(formData, "invoiceId");
    const amount = decimal(formData, "amount");
    const reason = text(formData, "reason");
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Waiver amount must be greater than zero." };
    }
    if (!reason) return { error: "A waiver reason is required." };

    const invoice = await prisma.feeInvoice.findFirst({
      where: { id: invoiceId, projectId: session.projectId },
    });
    if (!invoice) return { error: "Invoice not found." };

    const outstanding = Number(invoice.amount) - Number(invoice.amountPaid);
    if (amount > outstanding + 0.001) {
      return { error: `Waiver exceeds the outstanding balance (${outstanding.toFixed(2)}).` };
    }

    await prisma.$transaction(async (tx) => {
      await tx.feeWaiver.create({
        data: {
          projectId: session.projectId,
          studentId: invoice.studentId,
          invoiceId,
          amount,
          reason,
          approvedBy: session.sub,
        },
      });
      const newAmount = Number(invoice.amount) - amount;
      await tx.feeInvoice.update({
        where: { id: invoiceId },
        data: {
          amount: newAmount,
          status: newAmount <= Number(invoice.amountPaid) ? "PAID" : invoice.status === "PARTIAL" ? "PARTIAL" : "DUE",
        },
      });
      const account = await tx.studentFeeAccount.findUnique({
        where: { studentId: invoice.studentId },
      });
      if (account) {
        const nextBalance = Math.max(0, Number(account.balance) - amount);
        await tx.studentFeeAccount.update({
          where: { studentId: invoice.studentId },
          data: { balance: nextBalance },
        });
      }
    });

    await auditTenant(session, "WAIVER", "FeeInvoice", invoiceId, {
      amount,
      reason,
    });
    revalidate(session.projectSlug, "fees/bills");
    revalidate(session.projectSlug, `fees/bills/${invoiceId}`);
    return { success: "Waiver applied." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
