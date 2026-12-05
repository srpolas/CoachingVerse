"use client";

import { useActionState, useRef } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveSubjectTeachers } from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";

export function SubjectTeachersForm({
  subjectId,
  teachers,
  selectedIds,
}: {
  subjectId: string;
  teachers: Array<{ id: string; name: string; code: string }>;
  selectedIds: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveSubjectTeachers,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-3">
      <input type="hidden" name="subjectId" value={subjectId} />
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}
      {state?.error ? (
        <p className="text-sm text-destructive">{state.error}</p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {teachers.map((teacher) => (
          <label
            key={teacher.id}
            className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm"
          >
            <input
              type="checkbox"
              name="teacherIds"
              value={teacher.id}
              defaultChecked={selectedIds.includes(teacher.id)}
              className="h-4 w-4"
            />
            {teacher.name}
            <span className="text-xs text-muted-foreground">{teacher.code}</span>
          </label>
        ))}
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save teachers
      </Button>
    </form>
  );
}
