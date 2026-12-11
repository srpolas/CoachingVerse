"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { calendarDate, parseCalendarDate } from "@/lib/utils";
import {
  auditTenant,
  decimal,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

function revalidate(slug: string, ...paths: string[]) {
  for (const path of paths) revalidatePath(`/t/${slug}/${path}`);
}

/** Students of a class, narrowed by section and group when given. */
async function feeStudents(
  projectId: string,
  classId: string,
  houseId: string | null,
  group: string | null,
) {
  return prisma.student.findMany({
    where: {
      projectId,
      classId,
      deletedAt: null,
      ...(houseId ? { houseId } : {}),
      ...(group && group !== "COMMON" ? { group: group as never } : {}),
    },
    select: { id: true, name: true, feeAccount: { select: { id: true } } },
    orderBy: { roll: "asc" },
  });
}

function scopeOf(formData: FormData) {
  return {
    classId: text(formData, "classId"),
    houseId: optionalText(formData, "houseId"),
    group: optionalText(formData, "group"),
  };
}

/**
 * Gives every matching student the same fee package, creating the fee account
 * for those without one. With "only students without a package" ticked, an
 * existing assignment is kept.
 */
export async function batchAssignPackage(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const { classId, houseId, group } = scopeOf(formData);
    const packageId = text(formData, "packageId");
    if (!classId || !packageId) return { error: "Select a class and a package." };
    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId, deletedAt: null },
      select: { id: true },
    });
    const pkg = await prisma.feePackage.findFirst({
      where: { id: packageId, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true, classId: true },
    });
    if (!cls) return { error: "Class not found." };
    if (!pkg) return { error: "Fee package not found." };
    if (pkg.classId && pkg.classId !== classId) {
      return { error: "That package belongs to another class." };
    }

    const onlyMissing = formData.get("onlyMissing") === "on";
    const students = await feeStudents(session.projectId, classId, houseId, group);
    const accounts = await prisma.studentFeeAccount.findMany({
      where: {
        projectId: session.projectId,
        studentId: { in: students.map((student) => student.id) },
      },
      select: { studentId: true, packageId: true },
    });
    const assigned = new Map(accounts.map((row) => [row.studentId, row.packageId]));
    const targets = students.filter(
      (student) => !onlyMissing || !assigned.get(student.id),
    );

    await prisma.$transaction(async (tx) => {
      for (const student of targets) {
        await tx.studentFeeAccount.upsert({
          where: { studentId: student.id },
          create: {
            projectId: session.projectId,
            studentId: student.id,
            packageId,
          },
          update: { packageId },
        });
      }
    });
    await auditTenant(session, "BATCH_ASSIGN", "StudentFeeAccount", classId, {
      packageId,
      assigned: targets.length,
      skipped: students.length - targets.length,
    });
    revalidate(session.projectSlug, "fees/accounts", "fees");
    return {
      success: `Assigned ${pkg.name} to ${targets.length} student(s)${
        students.length - targets.length > 0
          ? `; ${students.length - targets.length} kept theirs`
          : ""
      }.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Locks or unlocks the fee accounts of a whole class, section or group. */
export async function batchSetFeeLock(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const { classId, houseId, group } = scopeOf(formData);
    const locked = text(formData, "locked") === "true";
    if (!classId) return { error: "Select a class." };
    const students = await feeStudents(session.projectId, classId, houseId, group);
    const updated = await prisma.studentFeeAccount.updateMany({
      where: {
        projectId: session.projectId,
        studentId: { in: students.map((student) => student.id) },
      },
      data: { isLocked: locked },
    });
    await auditTenant(session, "BATCH_LOCK", "StudentFeeAccount", classId, {
      locked,
      updated: updated.count,
    });
    revalidate(session.projectSlug, "fees/accounts", "fees");
    return {
      success: `${locked ? "Locked" : "Unlocked"} ${updated.count} fee account(s) of ${students.length} student(s).`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Creates the missing fee accounts of a class, taking the class's own default
 * package when there is one, so bills can be generated for everyone.
 */
export async function syncFeeAccounts(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const { classId, houseId, group } = scopeOf(formData);
    if (!classId) return { error: "Select a class." };
    const students = await feeStudents(session.projectId, classId, houseId, group);
    const existing = await prisma.studentFeeAccount.findMany({
      where: {
        projectId: session.projectId,
        studentId: { in: students.map((student) => student.id) },
      },
      select: { studentId: true },
    });
    const have = new Set(existing.map((row) => row.studentId));
    const missing = students.filter((student) => !have.has(student.id));
    if (missing.length === 0) {
      return { success: "Every student already has a fee account." };
    }
    const fallback = await prisma.feePackage.findFirst({
      where: {
        projectId: session.projectId,
        deletedAt: null,
        isActive: true,
        OR: [{ classId }, { classId: null }],
      },
      orderBy: { classId: "desc" },
      select: { id: true, name: true },
    });

    await prisma.studentFeeAccount.createMany({
      data: missing.map((student) => ({
        projectId: session.projectId,
        studentId: student.id,
        packageId: fallback?.id ?? null,
      })),
    });
    await auditTenant(session, "SYNC_ACCOUNTS", "StudentFeeAccount", classId, {
      created: missing.length,
      packageId: fallback?.id ?? null,
    });
    revalidate(session.projectSlug, "fees/accounts", "fees");
    return {
      success: `Created ${missing.length} fee account(s)${
        fallback ? ` under ${fallback.name}` : " without a package"
      }.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Copies a fee package, its items included, under a new name. */
export async function cloneFeePackage(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const sourceId = text(formData, "sourceId");
    const name = text(formData, "name");
    if (!sourceId || !name) return { error: "Choose a package and give the copy a name." };
    const source = await prisma.feePackage.findFirst({
      where: { id: sourceId, projectId: session.projectId, deletedAt: null },
      include: { items: { orderBy: { order: "asc" } } },
    });
    if (!source) return { error: "Fee package not found." };
    const taken = await prisma.feePackage.findFirst({
      where: { projectId: session.projectId, name, deletedAt: null },
      select: { id: true },
    });
    if (taken) return { error: "A package with that name already exists." };

    const created = await prisma.feePackage.create({
      data: {
        projectId: session.projectId,
        classId: source.classId,
        name,
        description: source.description,
        amount: source.amount,
        isActive: source.isActive,
        items: {
          create: source.items.map((item) => ({
            projectId: session.projectId,
            feeItemId: item.feeItemId,
            amount: item.amount,
            order: item.order,
          })),
        },
      },
      select: { id: true },
    });
    await auditTenant(session, "CLONE", "FeePackage", created.id, {
      from: source.id,
      name,
    });
    revalidate(session.projectSlug, "fees/packages");
    return { success: `Copied “${source.name}” to “${name}”.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Generates the monthly bills of several classes in one go, using each
 * student's package (or the class's default). A bill that already exists for
 * the month is skipped.
 */
export async function generateBills(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const classIds = [...new Set(formData.getAll("classIds").map(String).filter(Boolean))];
    const year = int(formData, "year");
    const month = int(formData, "month");
    const billDate = parseCalendarDate(text(formData, "billDate")) ?? calendarDate();
    if (classIds.length === 0) return { error: "Select at least one class." };
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return { error: "Enter a valid year." };
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { error: "Month must be between 1 and 12." };
    }
    const classes = await prisma.class.findMany({
      where: {
        projectId: session.projectId,
        deletedAt: null,
        id: { in: classIds },
      },
      select: { id: true, name: true },
    });
    if (classes.length !== classIds.length) return { error: "Class not found." };

    const students = await prisma.student.findMany({
      where: {
        projectId: session.projectId,
        classId: { in: classIds },
        status: "ACTIVE",
        deletedAt: null,
      },
      include: { feeAccount: { include: { package: true } } },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
    });
    const fallbackPackages = await prisma.feePackage.findMany({
      where: {
        projectId: session.projectId,
        isActive: true,
        deletedAt: null,
        OR: [{ classId: { in: classIds } }, { classId: null }],
      },
      orderBy: { classId: "desc" },
    });
    const fallbackFor = (classId: string) =>
      fallbackPackages.find((pkg) => pkg.classId === classId) ??
      fallbackPackages.find((pkg) => !pkg.classId) ??
      null;
    if (fallbackPackages.length === 0) return { error: "Create an active fee package first." };

    let count = await prisma.feeInvoice.count({ where: { projectId: session.projectId } });
    let created = 0;
    let skipped = 0;
    await prisma.$transaction(async (tx) => {
      for (const student of students) {
        const pkg = student.feeAccount?.package ?? fallbackFor(student.classId);
        if (!pkg) {
          skipped += 1;
          continue;
        }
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
          select: { id: true },
        });
        if (existing) {
          skipped += 1;
          continue;
        }
        count += 1;
        const invoice = await tx.feeInvoice.create({
          data: {
            projectId: session.projectId,
            number: `FY-${year}${String(month).padStart(2, "0")}-${String(count).padStart(5, "0")}`,
            studentId: student.id,
            classId: student.classId,
            amount,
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
          select: { id: true },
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
            data: { balance: Number(account.balance) + amount, status: "DUE" },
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
    await auditTenant(session, "GENERATE_BILLS", "FeeInvoice", null, {
      classes: classes.length,
      year,
      month,
      created,
      skipped,
    });
    revalidate(session.projectSlug, "fees/bills", "fees/accounts", "fees");
    return {
      success: `Generated ${created} bill(s) for ${classes.length} class(es); skipped ${skipped}.`,
    };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Reverses a payment: the invoice's paid amount and the student's balance are
 * put back, and the entry stays in the ledger marked as rolled back.
 */
export async function rollbackFeePayment(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "delete");
    const id = text(formData, "id");
    const transaction = await prisma.feeTransaction.findFirst({
      where: { id, projectId: session.projectId },
      include: { invoice: { select: { id: true, amount: true, amountPaid: true, status: true } } },
    });
    if (!transaction) return { error: "Payment not found." };
    if (transaction.type !== "CREDIT") {
      return { error: "Only a payment can be rolled back." };
    }
    if (transaction.rolledBack) return { error: "This payment is already rolled back." };

    const amount = Number(transaction.amount);
    await prisma.$transaction(async (tx) => {
      await tx.feeTransaction.update({
        where: { id },
        data: { rolledBack: true, rolledBackAt: new Date() },
      });
      if (transaction.invoice) {
        const paid = Math.max(0, Number(transaction.invoice.amountPaid) - amount);
        await tx.feeInvoice.update({
          where: { id: transaction.invoice.id },
          data: {
            amountPaid: paid,
            status:
              paid <= 0
                ? "DUE"
                : paid >= Number(transaction.invoice.amount)
                  ? "PAID"
                  : "PARTIAL",
          },
        });
      }
      const account = await tx.studentFeeAccount.findUnique({
        where: { studentId: transaction.studentId },
      });
      if (account) {
        const balance = Number(account.balance) + amount;
        await tx.studentFeeAccount.update({
          where: { studentId: transaction.studentId },
          data: {
            balance,
            status: balance <= 0 ? "PAID" : "DUE",
          },
        });
      }
    });
    await auditTenant(session, "ROLLBACK", "FeeTransaction", id, { amount });
    revalidate(session.projectSlug, "fees/payments", "fees/bills", "fees/accounts", "fees");
    return { success: "Payment rolled back." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Adds a late fee to every unpaid bill of a month whose bill date has passed
 * the grace days. A bill gets one late fee only, so the action can be run
 * again safely.
 */
export async function applyLateFees(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const amount = decimal(formData, "amount");
    const graceDays = int(formData, "graceDays", 0);
    const year = int(formData, "year");
    const month = int(formData, "month");
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Late fee must be greater than zero." };
    }
    if (!Number.isInteger(year) || !Number.isInteger(month)) {
      return { error: "Choose the month the bills are for." };
    }
    const cutOff = new Date(Date.now() - Math.max(0, graceDays) * 86_400_000);
    const invoices = await prisma.feeInvoice.findMany({
      where: {
        projectId: session.projectId,
        year,
        month,
        status: { in: ["DUE", "PARTIAL"] },
        billDate: { lt: cutOff },
      },
      include: { items: { select: { description: true } } },
    });
    const targets = invoices.filter(
      (invoice) => !invoice.items.some((item) => item.description === "Late fee"),
    );
    if (targets.length === 0) {
      return { success: "Every unpaid bill of that month already has its late fee." };
    }
    await prisma.$transaction(async (tx) => {
      for (const invoice of targets) {
        await tx.feeInvoice.update({
          where: { id: invoice.id },
          data: {
            amount: Number(invoice.amount) + amount,
            items: {
              create: [
                {
                  projectId: session.projectId,
                  description: "Late fee",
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
            studentId: invoice.studentId,
            type: "DEBIT",
            amount,
            remarks: `Late fee for ${month}/${year}`,
          },
        });
        const account = await tx.studentFeeAccount.findUnique({
          where: { studentId: invoice.studentId },
          select: { balance: true },
        });
        if (account) {
          await tx.studentFeeAccount.update({
            where: { studentId: invoice.studentId },
            data: { balance: Number(account.balance) + amount, status: "DUE" },
          });
        }
      }
    });
    await auditTenant(session, "LATE_FEE", "FeeInvoice", null, {
      year,
      month,
      amount,
      added: targets.length,
    });
    revalidate(session.projectSlug, "fees/bills", "fees/accounts", "fees");
    return { success: `Added the late fee to ${targets.length} bill(s).` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Bills one student for chosen fee items — admission, an exam, or anything
 * else typed in — as a bill of its own, apart from the monthly bills.
 */
export async function createCustomBill(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "add");
    const studentId = text(formData, "studentId");
    const type = text(formData, "type") || "CUSTOM";
    const year = int(formData, "year");
    const month = int(formData, "month");
    const billDate = parseCalendarDate(text(formData, "billDate")) ?? calendarDate();
    let rows: Array<{ description: string; amount: number }>;
    try {
      rows = JSON.parse(text(formData, "items"));
    } catch {
      return { error: "Could not read the bill items." };
    }
    const items = (Array.isArray(rows) ? rows : [])
      .map((row) => ({
        description: String(row.description ?? "").trim(),
        amount: Number(row.amount),
      }))
      .filter((row) => row.description && Number.isFinite(row.amount) && row.amount > 0);
    if (!studentId) return { error: "Choose a student." };
    if (items.length === 0) return { error: "Add at least one item with an amount." };
    if (!Number.isInteger(year) || !Number.isInteger(month)) {
      return { error: "Choose the bill month and year." };
    }
    const student = await prisma.student.findFirst({
      where: { id: studentId, projectId: session.projectId, deletedAt: null },
      select: { id: true, name: true, classId: true },
    });
    if (!student) return { error: "Student not found." };

    const existing = await prisma.feeInvoice.findFirst({
      where: {
        projectId: session.projectId,
        studentId: student.id,
        year,
        month,
        type,
      },
      select: { id: true },
    });
    if (existing) {
      return { error: "That student already has a bill of this kind for the month." };
    }
    const total = items.reduce((sum, row) => sum + row.amount, 0);
    const count = await prisma.feeInvoice.count({ where: { projectId: session.projectId } });
    const invoice = await prisma.feeInvoice.create({
      data: {
        projectId: session.projectId,
        number: `FY-${year}${String(month).padStart(2, "0")}-${String(count + 1).padStart(5, "0")}`,
        studentId: student.id,
        classId: student.classId,
        amount: total,
        billDate,
        year,
        month,
        type,
        status: "DUE",
        items: {
          create: items.map((row) => ({
            projectId: session.projectId,
            description: row.description,
            amount: row.amount,
          })),
        },
      },
      select: { id: true },
    });
    await prisma.$transaction(async (tx) => {
      await tx.feeTransaction.create({
        data: {
          projectId: session.projectId,
          invoiceId: invoice.id,
          studentId: student.id,
          type: "DEBIT",
          amount: total,
          date: billDate,
          remarks: `Bill ${type} ${month}/${year}`,
        },
      });
      const account = await tx.studentFeeAccount.findUnique({
        where: { studentId: student.id },
      });
      if (account) {
        await tx.studentFeeAccount.update({
          where: { studentId: student.id },
          data: { balance: Number(account.balance) + total, status: "DUE" },
        });
      } else {
        await tx.studentFeeAccount.create({
          data: {
            projectId: session.projectId,
            studentId: student.id,
            balance: total,
            status: "DUE",
          },
        });
      }
    });
    await auditTenant(session, "CREATE_BILL", "FeeInvoice", invoice.id, {
      studentId: student.id,
      type,
      total,
    });
    revalidate(session.projectSlug, "fees/bills", "fees/accounts", "fees");
    return { success: `Billed ${student.name} for ${total.toFixed(2)}.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/**
 * Marks an incoming gateway payment as received and puts it on its bill.
 * The amount is checked against what the bill still owes, so a short or
 * duplicated notice cannot overpay it.
 */
export async function settleGatewayTxn(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const id = text(formData, "id");
    const txn = await prisma.paymentGatewayTxn.findFirst({
      where: { id, projectId: session.projectId },
    });
    if (!txn) return { error: "Gateway payment not found." };
    if (txn.status === "COMPLETED") return { error: "This payment is already settled." };
    if (txn.status === "FAILED") return { error: "A failed payment cannot be settled." };
    if (!txn.invoiceNumber) {
      return { error: "The gateway payment does not say which bill it belongs to." };
    }
    const invoice = await prisma.feeInvoice.findFirst({
      where: { projectId: session.projectId, number: txn.invoiceNumber },
      select: { id: true, amount: true, amountPaid: true, status: true, studentId: true },
    });
    if (!invoice) return { error: `No bill numbered ${txn.invoiceNumber}.` };
    if (invoice.status === "VOID") return { error: "That bill is void." };
    const amount = Number(txn.amount);
    const balance = Number(invoice.amount) - Number(invoice.amountPaid);
    if (amount > balance + 0.001) {
      return { error: `The payment exceeds the bill balance (${balance.toFixed(2)}).` };
    }

    const paid = Number(invoice.amountPaid) + amount;
    await prisma.$transaction(async (tx) => {
      await tx.feeTransaction.create({
        data: {
          projectId: session.projectId,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          type: "CREDIT",
          amount,
          method: txn.provider,
          reference: txn.refNo,
          remarks: `Gateway payment ${txn.provider} ${txn.refNo}`,
        },
      });
      await tx.feeInvoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: paid,
          status: paid >= Number(invoice.amount) ? "PAID" : "PARTIAL",
        },
      });
      const account = await tx.studentFeeAccount.findUnique({
        where: { studentId: invoice.studentId },
      });
      if (account) {
        const next = Math.max(0, Number(account.balance) - amount);
        await tx.studentFeeAccount.update({
          where: { studentId: invoice.studentId },
          data: { balance: next, status: next <= 0 ? "PAID" : "PARTIAL" },
        });
      }
      await tx.paymentGatewayTxn.update({
        where: { id: txn.id },
        data: { status: "COMPLETED", txnDate: txn.txnDate ?? new Date() },
      });
    });
    await auditTenant(session, "SETTLE_GATEWAY", "PaymentGatewayTxn", txn.id, {
      amount,
      invoice: txn.invoiceNumber,
    });
    revalidate(session.projectSlug, "fees/gateways", "fees/payments", "fees/bills", "fees");
    return { success: `Settled ${txn.provider} payment of ${amount.toFixed(2)} on ${txn.invoiceNumber}.` };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Sets the day of the month bills are dated for a class. */
export async function saveFeeClassSetting(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "PayPanel", "edit");
    const classId = text(formData, "classId");
    const billingDay = int(formData, "billingDay", 1);
    if (!classId) return { error: "Select a class." };
    if (!Number.isInteger(billingDay) || billingDay < 1 || billingDay > 28) {
      return { error: "Billing day must be between 1 and 28." };
    }
    const cls = await prisma.class.findFirst({
      where: { id: classId, projectId: session.projectId },
      select: { id: true },
    });
    if (!cls) return { error: "Class not found." };
    await prisma.feeClassSetting.upsert({
      where: { classId },
      create: { projectId: session.projectId, classId, billingDay },
      update: { billingDay },
    });
    await auditTenant(session, "SAVE", "FeeClassSetting", classId, { billingDay });
    revalidate(session.projectSlug, "fees/settings", "fees");
    return { success: "Billing day saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
