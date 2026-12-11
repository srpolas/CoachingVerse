"use client";

import { useActionState, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveClassTestMarks } from "@/server/actions/class-tests";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type StudentRow = {
  id: string;
  code: string;
  name: string;
  roll: number;
  marks: number | null;
  isAbsent: boolean;
};

export function ClassTestMarkForm({
  classTestExamId,
  fullMark,
  students,
  disabled = false,
}: {
  classTestExamId: string;
  fullMark: number;
  students: StudentRow[];
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveClassTestMarks,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [rows, setRows] = useState<Record<string, { value: string; absent: boolean }>>(
    () =>
      Object.fromEntries(
        students.map((student) => [
          student.id,
          {
            value: student.marks == null ? "" : String(student.marks),
            absent: student.isAbsent,
          },
        ]),
      ),
  );

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="classTestExamId" value={classTestExamId} />
      <input
        type="hidden"
        name="rows"
        value={JSON.stringify(
          students.map((student) => ({
            studentId: student.id,
            marks:
              rows[student.id]?.value === ""
                ? null
                : Number(rows[student.id]?.value),
            isAbsent: rows[student.id]?.absent ?? false,
          })),
        )}
      />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr className="border-b border-border">
              <th className="h-11 px-3 text-left text-xs font-semibold uppercase text-muted-foreground">
                Roll
              </th>
              <th className="h-11 px-3 text-left text-xs font-semibold uppercase text-muted-foreground">
                Student
              </th>
              <th className="h-11 px-3 text-center text-xs font-semibold uppercase text-muted-foreground">
                Marks / {fullMark}
              </th>
              <th className="h-11 px-3 text-center text-xs font-semibold uppercase text-muted-foreground">
                Absent
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => {
              const row = rows[student.id];
              const over = row?.value !== "" && Number(row?.value) > fullMark;
              return (
                <tr key={student.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-muted-foreground">{student.roll}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{student.name}</p>
                    <p className="text-xs text-muted-foreground">{student.code}</p>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      inputMode="decimal"
                      value={row?.value ?? ""}
                      disabled={disabled || row?.absent}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (!/^\d*\.?\d*$/.test(value)) return;
                        setRows((current) => ({
                          ...current,
                          [student.id]: { ...current[student.id], value },
                        }));
                      }}
                      className={cn(
                        "h-9 w-24 rounded-md border border-input bg-background px-2 text-center text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        over && "border-rose-400 bg-rose-50 text-rose-700",
                      )}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={row?.absent ?? false}
                      disabled={disabled}
                      onChange={() =>
                        setRows((current) => ({
                          ...current,
                          [student.id]: {
                            ...current[student.id],
                            absent: !current[student.id]?.absent,
                          },
                        }))
                      }
                      className="h-4 w-4"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end">
        <Button type="submit" disabled={pending || disabled}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save class test marks
        </Button>
      </div>
    </form>
  );
}
