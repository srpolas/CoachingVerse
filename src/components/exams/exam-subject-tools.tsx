"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";
import {
  addAllClassSubjects,
  cloneExamSubjects,
} from "@/server/actions/exam-tools";

/**
 * Two ways to fill an exam at once: every active subject of the class, or the
 * subjects of another exam of the same class. Both keep the subjects already
 * there and copy the mark distribution.
 */
export function ExamSubjectTools({
  examId,
  className,
  sources,
}: {
  examId: string;
  className: string;
  sources: Array<{ id: string; name: string; category: string }>;
}) {
  const [addState, addAction, adding] = useActionState<FormState, FormData>(
    addAllClassSubjects,
    null,
  );
  const [cloneState, cloneAction, cloning] = useActionState<FormState, FormData>(
    cloneExamSubjects,
    null,
  );

  return (
    <div className="space-y-3">
      {addState?.error ?? cloneState?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {addState?.error ?? cloneState?.error}
        </p>
      ) : null}
      {addState?.success ?? cloneState?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {addState?.success ?? cloneState?.success}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <form action={addAction}>
          <input type="hidden" name="examId" value={examId} />
          <Button type="submit" variant="outline" disabled={adding}>
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Add every subject of {className}
          </Button>
        </form>

        <form action={cloneAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="examId" value={examId} />
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Copy the subjects of
            <select
              name="sourceExamId"
              required
              className="block h-10 w-64 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Choose an exam…</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                  {source.category === "MODEL_TEST" ? " (model test)" : ""}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline" disabled={cloning}>
            {cloning ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Copy subjects
          </Button>
        </form>
      </div>
    </div>
  );
}
