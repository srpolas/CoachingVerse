"use client";

import { useActionState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { regenerateMarks } from "@/server/actions/exams";
import type { FormState } from "@/components/forms/record-form";

/**
 * Recalculates saved marks with the exam's current pass rules. Without a
 * subject it re-grades the whole exam.
 */
export function RegradeButton({
  examId,
  subjectId,
  label = "Re-grade",
}: {
  examId: string;
  subjectId?: string;
  label?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    regenerateMarks,
    null,
  );

  return (
    <form
      action={action}
      className="inline-flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        if (
          !window.confirm(
            "Recalculate totals, grades and grade points with the current pass rules?",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="examId" value={examId} />
      {subjectId ? (
        <input type="hidden" name="subjectId" value={subjectId} />
      ) : null}
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="h-4 w-4" />
        )}
        {label}
      </Button>
      {state?.error ? (
        <span role="alert" className="text-xs text-rose-600">
          {state.error}
        </span>
      ) : null}
      {state?.success ? (
        <span role="status" className="text-xs text-emerald-700">
          {state.success}
        </span>
      ) : null}
    </form>
  );
}
