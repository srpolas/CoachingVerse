"use client";

import { useActionState, useRef } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import {
  createPackage,
  updatePackage,
  type ActionState,
} from "@/server/actions/platform";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export type PackageValues = {
  id?: string;
  name: string;
  description: string;
  billingCycle: "MONTHLY" | "YEARLY";
  basePrice: number;
  includedStudents: number;
  includedTeachers: number;
  extraStudentPrice: number;
  extraTeacherPrice: number;
  isActive: boolean;
};

export function PackageForm({ initial }: { initial?: PackageValues }) {
  const action = initial?.id ? updatePackage : createPackage;
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    action,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const values = initial ?? {
    name: "",
    description: "",
    billingCycle: "MONTHLY" as const,
    basePrice: 0,
    includedStudents: 100,
    includedTeachers: 10,
    extraStudentPrice: 0,
    extraTeacherPrice: 0,
    isActive: true,
  };

  return (
    <form ref={formRef} onSubmit={rememberValues} action={formAction} className="max-w-3xl space-y-4">
      {initial?.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Package name">
          <Input name="name" defaultValue={values.name} required />
        </Field>
        <Field label="Billing cycle">
          <Select name="billingCycle" defaultValue={values.billingCycle}>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description">
            <Textarea name="description" defaultValue={values.description} />
          </Field>
        </div>
        <Field label="Base price (BDT)">
          <Input
            name="basePrice"
            type="number"
            min={0}
            step="0.01"
            defaultValue={values.basePrice}
            required
          />
        </Field>
        <Field label="Included students">
          <Input
            name="includedStudents"
            type="number"
            min={0}
            step={1}
            defaultValue={values.includedStudents}
            required
          />
        </Field>
        <Field label="Extra student price (per seat)">
          <Input
            name="extraStudentPrice"
            type="number"
            min={0}
            step="0.01"
            defaultValue={values.extraStudentPrice}
          />
        </Field>
        <Field label="Included teachers">
          <Input
            name="includedTeachers"
            type="number"
            min={0}
            step={1}
            defaultValue={values.includedTeachers}
            required
          />
        </Field>
        <Field label="Extra teacher price (per seat)">
          <Input
            name="extraTeacherPrice"
            type="number"
            min={0}
            step="0.01"
            defaultValue={values.extraTeacherPrice}
          />
        </Field>
        <div className="flex items-center gap-2 pt-6">
          <input
            id="isActive"
            name="isActive"
            type="checkbox"
            defaultChecked={values.isActive}
            className="h-4 w-4 rounded border-input"
          />
          <label htmlFor="isActive" className="text-sm">
            Active (selectable for new subscriptions)
          </label>
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {initial?.id ? "Save package" : "Create package"}
      </Button>
    </form>
  );
}
