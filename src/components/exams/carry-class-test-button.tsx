"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";
import { applyClassTestMarks } from "@/server/actions/exams";

/**
 * Carries the linked class tests of one exam subject into the components
 * flagged "include class test". Those components are overwritten, so the
 * user is asked first.
 */
export function CarryClassTestButton({
  examId,
  subjectId,
  linkedTests,
  percent,
}: {
  examId: string;
  subjectId: string;
  linkedTests: number;
  /** The percentage set in the class-test settings. */
  percent: number;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    applyClassTestMarks,
    null,
  );
  const none = linkedTests === 0;

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        const question = `Carry the marks of ${linkedTests} class test${linkedTests === 1 ? "" : "s"} into this subject at ${percent}% of each student's average? Components flagged "include class test" will be overwritten.`;
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <Button type="submit" variant="outline" size="sm" disabled={pending || none}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Carry class-test marks
      </Button>
      {state?.error ? (
        <span className="text-xs text-destructive">{state.error}</span>
      ) : null}
      {state?.success ? (
        <span className="text-xs text-emerald-700">{state.success}</span>
      ) : null}
    </form>
  );
}
