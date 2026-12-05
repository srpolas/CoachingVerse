"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";

/**
 * A one-button form for list-row actions. Without `confirmText` the action
 * runs at once (activate / deactivate); with it, the user is asked first.
 */
export function ConfirmForm({
  action,
  hidden,
  confirmText,
  children,
  variant = "outline",
  className,
  title,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  hidden?: Record<string, string>;
  confirmText?: string;
  children: React.ReactNode;
  variant?: "outline" | "destructive" | "ghost" | "default";
  className?: string;
  title?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    null,
  );

  return (
    <form
      action={formAction}
      className={className}
      title={title}
      onSubmit={(event) => {
        if (confirmText && !window.confirm(confirmText)) event.preventDefault();
      }}
    >
      {hidden
        ? Object.entries(hidden).map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))
        : null}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {children}
      </Button>
      {state?.error ? (
        <span className="ml-2 text-xs text-destructive">{state.error}</span>
      ) : null}
    </form>
  );
}
