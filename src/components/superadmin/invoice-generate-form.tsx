"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { generateInvoice, type ActionState } from "@/server/actions/platform";
import { calculateSubscriptionInvoice } from "@/lib/invoices";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type SubscriptionOption = {
  id: string;
  projectName: string;
  packageName: string;
  studentQuota: number;
  teacherQuota: number;
  billingCycle: "MONTHLY" | "YEARLY";
  basePrice: number;
  includedStudents: number;
  includedTeachers: number;
  extraStudentPrice: number;
  extraTeacherPrice: number;
};

export function InvoiceGenerateForm({
  subscriptions,
  defaultSubscriptionId,
}: {
  subscriptions: SubscriptionOption[];
  defaultSubscriptionId?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    generateInvoice,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [subscriptionId, setSubscriptionId] = useState(
    defaultSubscriptionId ?? subscriptions[0]?.id ?? "",
  );
  const [discount, setDiscount] = useState("0");
  const selected = subscriptions.find((s) => s.id === subscriptionId);

  const quote = useMemo(() => {
    if (!selected) return null;
    try {
      return calculateSubscriptionInvoice(
        {
          basePrice: selected.basePrice,
          includedStudents: selected.includedStudents,
          includedTeachers: selected.includedTeachers,
          extraStudentPrice: selected.extraStudentPrice,
          extraTeacherPrice: selected.extraTeacherPrice,
        },
        {
          studentQuota: selected.studentQuota,
          teacherQuota: selected.teacherQuota,
        },
        Number(discount) || 0,
      );
    } catch {
      return null;
    }
  }, [selected, discount]);

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {state?.error ? (
          <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
          </div>
        ) : null}
        <Field label="Subscription">
          <Select
            name="subscriptionId"
            value={subscriptionId}
            onChange={(e) => setSubscriptionId(e.target.value)}
            required
          >
            {subscriptions.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.projectName} — {sub.packageName} ({sub.studentQuota} students /{" "}
                {sub.teacherQuota} teachers)
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Discount (BDT)">
            <Input
              name="discount"
              type="number"
              min={0}
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </Field>
          <Field label="Due in (days)">
            <Input name="dueDays" type="number" min={0} step={1} defaultValue={14} />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          One invoice per subscription billing period. The invoice uses the
          period currently stored on the subscription.
        </p>
        <Button type="submit" disabled={pending || !selected}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Generate invoice
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {quote && selected ? (
            <>
              <p className="text-sm font-medium">
                {selected.projectName} · {selected.packageName}
              </p>
              {quote.items.map((item) => (
                <div
                  key={`${item.kind}-${item.description}`}
                  className="flex justify-between gap-3 text-sm"
                >
                  <div>
                    <p>{item.description}</p>
                    {item.quantity > 1 ? (
                      <p className="text-xs text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.unitPrice)}
                      </p>
                    ) : null}
                  </div>
                  <p>{formatCurrency(item.amount)}</p>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-3 text-sm font-semibold">
                <span>Total</span>
                <span>{formatCurrency(quote.total)}</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Select a subscription.</p>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
