"use client";

import { useActionState, useRef } from "react";
import { Check, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveOrder } from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { cn } from "@/lib/utils";

/**
 * The numerical-order cell of a list row. The number is edited in place and
 * saved when the field is left or Enter is pressed; the list then re-sorts.
 */
export function OrderCell({
  entity,
  id,
  value,
  canEdit,
}: {
  entity: "class" | "house" | "subject";
  id: string;
  value: number;
  canEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveOrder,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  if (!canEdit) {
    return <span className="tabular-nums">{value}</span>;
  }

  const submitIfChanged = (input: HTMLInputElement) => {
    if (input.value.trim() === "" || Number(input.value) === value) {
      input.value = String(value);
      return;
    }
    input.form?.requestSubmit();
  };

  return (
    <form ref={formRef} action={formAction}
      className="inline-flex items-center gap-1.5"
      onSubmit={(event) => {
        event.stopPropagation();
        rememberValues(event);
      }}
    >
      <input type="hidden" name="entity" value={entity} />
      <input type="hidden" name="id" value={id} />
      <input
        name="order"
        type="number"
        defaultValue={value}
        onBlur={(event) => submitIfChanged(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submitIfChanged(event.currentTarget);
          }
        }}
        aria-label="Numerical order"
        title="Change the order, then press Enter or click outside to save"
        className={cn(
          "h-8 w-16 rounded-md border border-transparent bg-transparent px-2 text-center text-sm tabular-nums",
          "hover:border-border hover:bg-background focus:border-border focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring",
          state?.error && "border-destructive",
        )}
      />
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
      ) : state?.success ? (
        <Check className="h-3.5 w-3.5 text-emerald-600" />
      ) : null}
      {state?.error ? (
        <span
          role="alert"
          className="max-w-48 text-xs text-destructive"
        >
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
