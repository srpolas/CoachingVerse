"use client";

import { useActionState, useRef } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { reviewQuotaRequest, type ActionState } from "@/server/actions/platform";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function QuotaReviewForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    reviewQuotaRequest,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </div>
      ) : null}
      <Field label="Review note">
        <Textarea
          name="reviewNote"
          placeholder="Optional note stored with the decision."
          className="min-h-[60px]"
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" name="decision" value="APPROVE" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Approve &amp; raise quota
        </Button>
        <Button
          type="submit"
          name="decision"
          value="REJECT"
          variant="outline"
          disabled={pending}
        >
          Reject
        </Button>
      </div>
    </form>
  );
}
