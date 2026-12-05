"use client";

import { useActionState, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { updateSubscription, type ActionState } from "@/server/actions/platform";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { PackageOption } from "./project-form";

export function SubscriptionForm({
  projectId,
  packages,
  current,
}: {
  projectId: string;
  packages: PackageOption[];
  current: {
    packageId: string;
    studentQuota: number;
    teacherQuota: number;
    billingCycle: "MONTHLY" | "YEARLY";
  };
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    updateSubscription,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [billingCycle, setBillingCycle] = useState(current.billingCycle);

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </div>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Package">
          <Select name="packageId" defaultValue={current.packageId}>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Billing cycle">
          <Select
            name="billingCycle"
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as "MONTHLY" | "YEARLY")}
          >
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </Select>
        </Field>
        <Field label="Student quota">
          <Input
            name="studentQuota"
            type="number"
            min={0}
            step={1}
            defaultValue={current.studentQuota}
            required
          />
        </Field>
        <Field label="Teacher quota">
          <Input
            name="teacherQuota"
            type="number"
            min={0}
            step={1}
            defaultValue={current.teacherQuota}
            required
          />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save subscription
      </Button>
    </form>
  );
}
