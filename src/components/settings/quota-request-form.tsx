"use client";

import { useActionState, useRef } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { requestQuotaIncrease } from "@/server/actions/settings";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function QuotaRequestForm({
  studentQuota,
  teacherQuota,
}: {
  studentQuota: number;
  teacherQuota: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    requestQuotaIncrease,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state, { clearOnSuccess: true });

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quota type">
          <Select name="type" defaultValue="STUDENTS">
            <option value="STUDENTS">Students (current {studentQuota})</option>
            <option value="TEACHERS">Teachers (current {teacherQuota})</option>
          </Select>
        </Field>
        <Field label="Requested limit">
          <Input
            name="requestedLimit"
            type="number"
            min={1}
            defaultValue={studentQuota + 50}
            required
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Reason">
            <Textarea
              name="reason"
              placeholder="Why do you need more seats?"
              required
            />
          </Field>
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Send className="h-4 w-4" />
        )}
        Submit request
      </Button>
    </form>
  );
}
