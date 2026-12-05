"use client";

import { useActionState, useRef } from "react";
import { AlertCircle, CheckCircle2, Loader2, Pencil } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { saveExamSubjectSettings } from "@/server/actions/exams";
import type { FormState } from "@/server/actions/tenant-shared";

export type EditorComponent = {
  id: string;
  componentKey: string;
  label: string;
  totalMark: string;
  passMark: string;
  convertTo: string | null;
  convertPass: string | null;
};

/**
 * Inline editor for one exam subject: full mark, pass rules and the component
 * (mark distribution) rows. Kept as a client form so saving gives feedback
 * without leaving the exam page.
 */
export function ExamSubjectEditor({
  examSubject,
}: {
  examSubject: {
    id: string;
    name: string;
    fullMark: string;
    overallPassMark: string;
    passingType: "OVERALL" | "INDIVIDUAL";
    components: EditorComponent[];
  };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveExamSubjectSettings,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  return (
    <details className="group rounded-xl border border-border bg-muted/20 p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Pencil className="h-4 w-4" /> Edit {examSubject.name}
      </summary>

      <form ref={formRef} onSubmit={rememberValues} action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="id" value={examSubject.id} />
        {state?.error ? (
          <p className="flex items-center gap-2 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4" /> {state.error}
          </p>
        ) : null}
        {state?.success ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {state.success}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-medium">
            Full mark
            <Input
              name="fullMark"
              type="number"
              min={1}
              defaultValue={examSubject.fullMark}
              required
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Overall pass mark
            <Input
              name="overallPassMark"
              type="number"
              min={0}
              defaultValue={examSubject.overallPassMark}
              required
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Passing type
            <Select name="passingType" defaultValue={examSubject.passingType}>
              <option value="OVERALL">Overall total</option>
              <option value="INDIVIDUAL">Each component</option>
            </Select>
          </label>
        </div>

        {examSubject.components.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No components — the subject is marked with a single total.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Mark distribution
            </p>
            {examSubject.components.map((component) => (
              <div
                key={component.id}
                className="grid gap-2 rounded-lg border border-border bg-background p-2 sm:grid-cols-[1fr_90px_90px_110px]"
              >
                <label className="space-y-1 text-xs">
                  <span className="font-medium">{component.componentKey}</span>
                  <Input
                    name={`component.${component.componentKey}.label`}
                    defaultValue={component.label}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium">Total</span>
                  <Input
                    name={`component.${component.componentKey}.totalMark`}
                    type="number"
                    min={0}
                    step="0.01"
                    defaultValue={component.totalMark}
                    required
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium">Pass</span>
                  <Input
                    name={`component.${component.componentKey}.passMark`}
                    type="number"
                    min={0}
                    step="0.01"
                    defaultValue={component.passMark}
                    required
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium">Converts to</span>
                  <Input
                    name={`component.${component.componentKey}.convertTo`}
                    type="number"
                    min={0}
                    step="0.01"
                    defaultValue={component.convertTo ?? ""}
                  />
                </label>
              </div>
            ))}
          </div>
        )}

        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save subject settings
        </Button>
      </form>
    </details>
  );
}
