"use client";

import { useActionState, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { recordFeePayment } from "@/server/actions/fees";
import type { FormState } from "@/components/forms/record-form";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function FeePaymentForm({
  invoiceId,
  balance,
}: {
  invoiceId: string;
  balance: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    recordFeePayment,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : "0");

  if (balance <= 0) {
    return (
      <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
        This invoice is fully paid.
      </p>
    );
  }

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" hint={`Outstanding ${formatCurrency(balance)}`}>
          <Input
            name="amount"
            type="number"
            min={0.01}
            max={balance}
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </Field>
        <Field label="Method">
          <Select name="method" defaultValue="CASH">
            <option value="CASH">Cash</option>
            <option value="BANK">Bank</option>
            <option value="BKASH">bKash</option>
            <option value="NAGAD">Nagad</option>
            <option value="ROCKET">Rocket</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <Field label="Reference">
          <Input name="reference" placeholder="Receipt / transaction no." />
        </Field>
        <Field label="Remarks">
          <Input name="remarks" placeholder="Optional" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Record payment
      </Button>
    </form>
  );
}
