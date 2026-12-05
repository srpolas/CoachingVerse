"use client";

import { useActionState, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveStudentSubjects } from "@/server/actions/people";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

type SubjectOption = { id: string; name: string; type: string };

const TYPES = ["NONE", "MAJOR", "FOURTH", "ADDITIONAL"] as const;

export function StudentSubjectsForm({
  studentId,
  subjects,
  initial,
}: {
  studentId: string;
  subjects: Array<{ id: string; name: string; code: string | null }>;
  initial: SubjectOption[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveStudentSubjects,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [selection, setSelection] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      subjects.map((subject) => [
        subject.id,
        initial.find((row) => row.id === subject.id)?.type ?? "NONE",
      ]),
    ),
  );

  const rows = Object.entries(selection)
    .filter(([, type]) => type !== "NONE")
    .map(([subjectId, type]) => ({ subjectId, type }));

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-3">
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="subjects" value={JSON.stringify(rows)} />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      <div className="divide-y divide-border rounded-xl border border-border">
        {subjects.map((subject) => (
          <div
            key={subject.id}
            className="flex items-center justify-between gap-3 p-2.5 text-sm"
          >
            <span>
              {subject.name}
              {subject.code ? (
                <span className="ml-2 text-xs text-muted-foreground">
                  {subject.code}
                </span>
              ) : null}
            </span>
            <Select
              value={selection[subject.id] ?? "NONE"}
              onChange={(e) =>
                setSelection((current) => ({
                  ...current,
                  [subject.id]: e.target.value,
                }))
              }
              className="h-9 w-40"
            >
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === "NONE" ? "Not enrolled" : type}
                </option>
              ))}
            </Select>
          </div>
        ))}
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save subjects
      </Button>
    </form>
  );
}
