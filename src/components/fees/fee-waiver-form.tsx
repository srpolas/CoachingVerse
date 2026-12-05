"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { applyFeeWaiver } from "@/server/actions/fees";
import type { FormState } from "@/components/forms/record-form";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function FeeWaiverForm({
  invoiceId,
  outstanding,
}: {
  invoiceId: string;
  outstanding: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    applyFeeWaiver,
    null,
  );

  if (outstanding <= 0) return null;

  return (
    <form action={action} className="space-y-4">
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
        <Field label="Waiver amount" hint={`Outstanding ${formatCurrency(outstanding)}`}>
          <Input
            name="amount"
            type="number"
            min={0.01}
            max={outstanding}
            step="0.01"
            required
          />
        </Field>
        <Field label="Reason">
          <Input name="reason" placeholder="Scholarship, hardship…" required />
        </Field>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Apply waiver
      </Button>
    </form>
  );
}
