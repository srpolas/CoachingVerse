"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";

/**
 * A `type="button"` trigger that runs a server action in a transition. Unlike
 * ConfirmForm it renders no form, so it is safe to place inside another form
 * (for example a per-row action in a table that is itself one big form).
 */
export function ActionButton({
  action,
  hidden,
  confirmText,
  children,
  variant = "outline",
  size = "sm",
  className,
  title,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  hidden?: Record<string, string>;
  confirmText?: string;
  children: React.ReactNode;
  variant?: "outline" | "destructive" | "ghost" | "default" | "secondary" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
  title?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        title={title}
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          const formData = new FormData();
          for (const [key, value] of Object.entries(hidden ?? {})) {
            formData.append(key, value);
          }
          setError(null);
          startTransition(async () => {
            const result = await action(null, formData);
            setError(result?.error ?? null);
          });
        }}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {children}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
