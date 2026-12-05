"use client";

import { useActionState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { Button } from "@/components/ui/button";
import { updateCardStatus } from "@/server/actions/id-cards";
import type { FormState } from "@/server/actions/tenant-shared";

const STATUSES = ["PENDING", "SENT_TO_PRINT", "PRINTED", "DELIVERED"];

export function CardStatusForm({
  targetType,
  personId,
  status,
}: {
  targetType: "STUDENT" | "TEACHER" | "STAFF";
  personId: string;
  status: string | null;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateCardStatus,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="flex items-center gap-1">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="personId" value={personId} />
      <select
        name="status"
        defaultValue={status ?? "PENDING"}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
      >
        {STATUSES.map((value) => (
          <option key={value} value={value}>
            {value.replace(/_/g, " ").toLowerCase()}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
        Save
      </Button>
      {state?.error ? (
        <span className="text-xs text-rose-700">{state.error}</span>
      ) : null}
    </form>
  );
}
