import { describe, expect, it } from "vitest";
import {
  calculateSubscriptionInvoice,
  invoiceStatusFor,
  monthlyEquivalent,
  nextPeriodStart,
} from "@/lib/invoices";

const starter = {
  basePrice: 4999,
  includedStudents: 200,
  includedTeachers: 15,
  extraStudentPrice: 15,
  extraTeacherPrice: 150,
};

describe("calculateSubscriptionInvoice", () => {
  it("bills only the base price when quotas are included", () => {
    const calc = calculateSubscriptionInvoice(starter, {
      studentQuota: 150,
      teacherQuota: 10,
    });
    expect(calc.subtotal).toBe(4999);
    expect(calc.total).toBe(4999);
    expect(calc.items).toHaveLength(1);
  });

  it("bills extra student and teacher seats", () => {
    const calc = calculateSubscriptionInvoice(starter, {
      studentQuota: 300,
      teacherQuota: 20,
    });
    expect(calc.items).toHaveLength(3);
    expect(calc.subtotal).toBe(7249); // 4999 + 100*15 + 5*150
    expect(calc.total).toBe(7249);
  });

  it("applies a discount and clamps it to the subtotal", () => {
    const calc = calculateSubscriptionInvoice(
      starter,
      { studentQuota: 300, teacherQuota: 20 },
      1000,
    );
    expect(calc.total).toBe(6249);
    const over = calculateSubscriptionInvoice(
      starter,
      { studentQuota: 300, teacherQuota: 20 },
      999999,
    );
    expect(over.discount).toBe(7249);
    expect(over.total).toBe(0);
  });

  it("rejects negative quotas or discounts", () => {
    expect(() =>
      calculateSubscriptionInvoice(starter, {
        studentQuota: -1,
        teacherQuota: 10,
      }),
    ).toThrow();
    expect(() =>
      calculateSubscriptionInvoice(
        starter,
        { studentQuota: 100, teacherQuota: 10 },
        -5,
      ),
    ).toThrow();
  });

  it("does not charge for zero-priced extras", () => {
    const calc = calculateSubscriptionInvoice(
      { ...starter, extraStudentPrice: 0, extraTeacherPrice: 0 },
      { studentQuota: 400, teacherQuota: 50 },
    );
    expect(calc.total).toBe(4999);
  });
});

describe("invoiceStatusFor", () => {
  it("derives payment status", () => {
    expect(invoiceStatusFor(1000, 0)).toBe("SENT");
    expect(invoiceStatusFor(1000, 400)).toBe("PARTIAL");
    expect(invoiceStatusFor(1000, 1000)).toBe("PAID");
  });
});

describe("period helpers", () => {
  it("advances a month", () => {
    const next = nextPeriodStart(new Date("2026-01-31T00:00:00Z"), "MONTHLY");
    expect(next.getMonth()).toBe(2); // JS rolls 31 Jan + 1 month into March
  });
  it("advances a year", () => {
    const next = nextPeriodStart(new Date("2026-06-15T00:00:00Z"), "YEARLY");
    expect(next.getFullYear()).toBe(2027);
  });
  it("normalizes yearly to monthly", () => {
    expect(monthlyEquivalent(12000, "YEARLY")).toBe(1000);
    expect(monthlyEquivalent(12000, "MONTHLY")).toBe(12000);
  });
});
