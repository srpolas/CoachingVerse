"use client";

import { useActionState, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import { monthName } from "@/lib/utils";
import { applyLateFees, createCustomBill, generateBills } from "@/server/actions/fees-bulk";

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

type Option = { value: string; label: string };

/** Messages of one action, shown above its form. */
function Notes({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) {
    return <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{state.error}</p>;
  }
  if (state.success) {
    return (
      <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{state.success}</p>
    );
  }
  return null;
}

const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: monthName(index + 1),
}));

/** Bills several classes for a month in one go. */
export function MultiClassBillsForm({
  classes,
  year,
  month,
  billDate,
}: {
  classes: Option[];
  year: number;
  month: number;
  billDate: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(generateBills, null);
  return (
    <form action={action} className="space-y-3">
      <Notes state={state} />
      <label className={labelClass}>
        Classes (hold Ctrl or Shift to pick more than one)
        <Select name="classIds" multiple size={Math.min(6, Math.max(3, classes.length))} required>
          {classes.map((cls) => (
            <option key={cls.value} value={cls.value}>
              {cls.label}
            </option>
          ))}
        </Select>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={labelClass}>
          Year
          <Input name="year" type="number" defaultValue={year} />
        </label>
        <label className={labelClass}>
          Month
          <Select name="month" defaultValue={String(month)}>
            {MONTHS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Bill date
          <Input name="billDate" type="date" defaultValue={billDate} />
        </label>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Generate for the chosen classes
      </Button>
    </form>
  );
}

/** Adds a late fee to the unpaid bills of a month. */
export function LateFeeForm({ year, month }: { year: number; month: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(applyLateFees, null);
  return (
    <form action={action} className="space-y-3">
      <Notes state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Late fee amount
          <Input name="amount" type="number" min={0} step="0.01" required />
        </label>
        <label className={labelClass}>
          Grace days
          <Input name="graceDays" type="number" min={0} defaultValue={0} />
        </label>
        <label className={labelClass}>
          Year of the bills
          <Input name="year" type="number" defaultValue={year} />
        </label>
        <label className={labelClass}>
          Month of the bills
          <Select name="month" defaultValue={String(month)}>
            {MONTHS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Add the late fee to unpaid bills
      </Button>
    </form>
  );
}

type BillRow = { description: string; amount: string };

/** Bills one student for items typed in by hand: admission, an exam, fines. */
export function CustomBillForm({
  students,
  year,
  month,
  billDate,
}: {
  students: Option[];
  year: number;
  month: number;
  billDate: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createCustomBill, null);
  const [rows, setRows] = useState<BillRow[]>([{ description: "", amount: "" }]);
  const update = (index: number, patch: Partial<BillRow>) =>
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  return (
    <form action={action} className="space-y-3">
      <Notes state={state} />
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          rows.map((row) => ({ description: row.description, amount: Number(row.amount) || 0 })),
        )}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <label className={`${labelClass} sm:col-span-2`}>
          Student
          <Select name="studentId" required>
            <option value="">Choose a student…</option>
            {students.map((student) => (
              <option key={student.value} value={student.value}>
                {student.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Kind of bill
          <Select name="type" defaultValue="CUSTOM">
            <option value="CUSTOM">Custom</option>
            <option value="ADMISSION">Admission</option>
            <option value="EXAM">Examination</option>
            <option value="FINE">Fine</option>
          </Select>
        </label>
        <label className={labelClass}>
          Year
          <Input name="year" type="number" defaultValue={year} />
        </label>
        <label className={labelClass}>
          Month
          <Select name="month" defaultValue={String(month)}>
            {MONTHS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Bill date
          <Input name="billDate" type="date" defaultValue={billDate} />
        </label>
      </div>

      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={row.description}
              onChange={(event) => update(index, { description: event.target.value })}
              placeholder="What it is for"
              aria-label="What the charge is for"
              className="flex-1"
            />
            <Input
              value={row.amount}
              onChange={(event) => update(index, { amount: event.target.value })}
              type="number"
              min={0}
              step="0.01"
              placeholder="Amount"
              aria-label="Amount"
              className="w-32"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRows((current) => current.filter((_, position) => position !== index))}
              disabled={rows.length === 1}
              aria-label="Remove this line"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRows((current) => [...current, { description: "", amount: "" }])}
          >
            <Plus className="h-4 w-4" /> Add a line
          </Button>
          <span className="text-sm font-medium">Total: {total.toFixed(2)}</span>
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Create the bill
      </Button>
    </form>
  );
}
