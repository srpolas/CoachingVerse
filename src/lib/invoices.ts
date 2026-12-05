/**
 * Subscription invoice math.
 *
 * A package provides included student/teacher seats. A project subscribes with
 * explicit quotas; every seat above the included amount is billed per unit.
 * Price is based on the quotas the SuperAdmin sells — not current usage.
 */

export type PackagePricing = {
  basePrice: number;
  includedStudents: number;
  includedTeachers: number;
  extraStudentPrice: number;
  extraTeacherPrice: number;
};

export type QuotaConfig = {
  studentQuota: number;
  teacherQuota: number;
};

export type InvoiceLine = {
  kind: "BASE" | "STUDENT_SEAT" | "TEACHER_SEAT" | "ADJUSTMENT";
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
};

export type InvoiceCalculation = {
  items: InvoiceLine[];
  subtotal: number;
  discount: number;
  total: number;
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateSubscriptionInvoice(
  pkg: PackagePricing,
  quota: QuotaConfig,
  discount = 0,
): InvoiceCalculation {
  if (quota.studentQuota < 0 || quota.teacherQuota < 0) {
    throw new Error("Quotas cannot be negative.");
  }
  if (discount < 0) throw new Error("Discount cannot be negative.");

  const items: InvoiceLine[] = [
    {
      kind: "BASE",
      description: "Base package fee",
      quantity: 1,
      unitPrice: round2(pkg.basePrice),
      amount: round2(pkg.basePrice),
    },
  ];

  const extraStudents = Math.max(0, quota.studentQuota - pkg.includedStudents);
  if (extraStudents > 0 && pkg.extraStudentPrice > 0) {
    items.push({
      kind: "STUDENT_SEAT",
      description: `Additional student seats (${pkg.includedStudents} included)`,
      quantity: extraStudents,
      unitPrice: round2(pkg.extraStudentPrice),
      amount: round2(extraStudents * pkg.extraStudentPrice),
    });
  }

  const extraTeachers = Math.max(0, quota.teacherQuota - pkg.includedTeachers);
  if (extraTeachers > 0 && pkg.extraTeacherPrice > 0) {
    items.push({
      kind: "TEACHER_SEAT",
      description: `Additional teacher seats (${pkg.includedTeachers} included)`,
      quantity: extraTeachers,
      unitPrice: round2(pkg.extraTeacherPrice),
      amount: round2(extraTeachers * pkg.extraTeacherPrice),
    });
  }

  const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
  const appliedDiscount = round2(Math.min(discount, subtotal));
  if (appliedDiscount > 0) {
    items.push({
      kind: "ADJUSTMENT",
      description: "Discount",
      quantity: 1,
      unitPrice: -appliedDiscount,
      amount: -appliedDiscount,
    });
  }

  return {
    items,
    subtotal,
    discount: appliedDiscount,
    total: round2(subtotal - appliedDiscount),
  };
}

export function invoiceStatusFor(total: number, paid: number): "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID" {
  if (paid <= 0) return "SENT";
  if (paid >= total) return "PAID";
  return "PARTIAL";
}

export function nextPeriodStart(from: Date, cycle: "MONTHLY" | "YEARLY"): Date {
  const next = new Date(from);
  if (cycle === "MONTHLY") next.setMonth(next.getMonth() + 1);
  else next.setFullYear(next.getFullYear() + 1);
  return next;
}

export function monthlyEquivalent(total: number, cycle: "MONTHLY" | "YEARLY"): number {
  return cycle === "YEARLY" ? round2(total / 12) : round2(total);
}
