"use client";

import { useActionState, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveSubjectComponents } from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import {
  ComponentRows,
  type RecordedMarks,
} from "@/components/academic/component-rows";
import {
  defaultComponentRows,
  normalizeNumber,
  type ComponentRow,
} from "@/lib/academic";

export type { ComponentRow };

/** Quick editor for a subject's components on the subject page. */
export function ComponentsEditor({
  subjectId,
  initial,
  recorded,
}: {
  subjectId: string;
  initial: ComponentRow[];
  recorded?: RecordedMarks;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveSubjectComponents,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [rows, setRows] = useState<ComponentRow[]>(() =>
    initial.length > 0 ? initial : defaultComponentRows(),
  );

  const serialized = rows.map((row) => ({
    ...row,
    convertTo: normalizeNumber(row.convertTo),
    convertPass: normalizeNumber(row.convertPass),
  }));

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="subjectId" value={subjectId} />
      <input
        type="hidden"
        name="components"
        value={JSON.stringify(serialized)}
      />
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

      <ComponentRows rows={rows} onChange={setRows} recorded={recorded} />

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save components
        </Button>
      </div>
    </form>
  );
}
