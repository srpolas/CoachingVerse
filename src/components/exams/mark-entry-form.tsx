"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveMarks } from "@/server/actions/exams";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MarkComponent = {
  key: string;
  label: string;
  totalMark: number;
  passMark: number;
  convertTo: number | null;
};

export type MarkStudentRow = {
  id: string;
  code: string;
  name: string;
  roll: number;
  isAbsent: boolean;
  marks: Record<string, number | null>;
};

type RowState = {
  isAbsent: boolean;
  values: Record<string, string>;
};

function convertedTotal(
  components: MarkComponent[],
  values: Record<string, string>,
): { total: number; hasAny: boolean } {
  let total = 0;
  let hasAny = false;
  for (const component of components) {
    const raw = Number(values[component.key]);
    if (values[component.key] === "" || Number.isNaN(raw)) continue;
    hasAny = true;
    total +=
      component.convertTo != null && component.totalMark > 0
        ? (Math.min(raw, component.totalMark) / component.totalMark) *
          component.convertTo
        : raw;
  }
  return { total: Math.round(total * 100) / 100, hasAny };
}

export function MarkEntryForm({
  examId,
  subjectId,
  components,
  students,
  disabled,
}: {
  examId: string;
  subjectId: string;
  components: MarkComponent[];
  students: MarkStudentRow[];
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveMarks,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(
      students.map((student) => [
        student.id,
        {
          isAbsent: student.isAbsent,
          values: Object.fromEntries(
            components.map((component) => [
              component.key,
              student.marks[component.key] == null
                ? ""
                : String(student.marks[component.key]),
            ]),
          ),
        },
      ]),
    ),
  );

  const setValue = (studentId: string, key: string, value: string) => {
    if (!/^\d*\.?\d*$/.test(value)) return;
    setRows((current) => ({
      ...current,
      [studentId]: {
        ...current[studentId],
        values: { ...current[studentId].values, [key]: value },
      },
    }));
  };

  const toggleAbsent = (studentId: string) => {
    setRows((current) => ({
      ...current,
      [studentId]: {
        ...current[studentId],
        isAbsent: !current[studentId].isAbsent,
      },
    }));
  };

  const payload = useMemo(
    () =>
      students.map((student) => {
        const row = rows[student.id];
        return {
          studentId: student.id,
          isAbsent: row?.isAbsent ?? false,
          marks: Object.fromEntries(
            components.map((component) => {
              const raw = row?.values[component.key] ?? "";
              return [component.key, raw === "" ? null : Number(raw)];
            }),
          ),
        };
      }),
    [students, rows, components],
  );

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="rows" value={JSON.stringify(payload)} />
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
              {components.map((component) => (
                <th
                  key={component.key}
                  className="h-11 px-2 text-center text-xs font-semibold uppercase text-muted-foreground"
                >
                  {component.label}
                  <span className="block text-[10px] font-normal normal-case">
                    /{component.totalMark}
                  </span>
                </th>
              ))}
              <th className="h-11 px-3 text-center text-xs font-semibold uppercase text-muted-foreground">
                Absent
              </th>
              <th className="h-11 px-3 text-right text-xs font-semibold uppercase text-muted-foreground">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((student, rowIndex) => {
              const row = rows[student.id];
              const { total } = convertedTotal(components, row?.values ?? {});
              return (
                <tr key={student.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-muted-foreground">{student.roll}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{student.name}</p>
                    <p className="text-xs text-muted-foreground">{student.code}</p>
                  </td>
                  {components.map((component, columnIndex) => {
                    const value = row?.values[component.key] ?? "";
                    const over =
                      value !== "" && Number(value) > component.totalMark;
                    return (
                      <td key={component.key} className="px-1.5 py-2">
                        <input
                          inputMode="decimal"
                          data-row={rowIndex}
                          data-col={columnIndex}
                          value={value}
                          disabled={disabled || row?.isAbsent}
                          onChange={(event) =>
                            setValue(student.id, component.key, event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === "ArrowDown") {
                              event.preventDefault();
                              const next = document.querySelector<HTMLInputElement>(
                                `input[data-row="${rowIndex + 1}"][data-col="${columnIndex}"]`,
                              );
                              next?.focus();
                            } else if (event.key === "ArrowUp") {
                              event.preventDefault();
                              const prev = document.querySelector<HTMLInputElement>(
                                `input[data-row="${rowIndex - 1}"][data-col="${columnIndex}"]`,
                              );
                              prev?.focus();
                            }
                          }}
                          className={cn(
                            "h-9 w-20 rounded-md border border-input bg-background px-2 text-center text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            over && "border-rose-400 bg-rose-50 text-rose-700",
                          )}
                        />
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={row?.isAbsent ?? false}
                      disabled={disabled}
                      onChange={() => toggleAbsent(student.id)}
                      className="h-4 w-4"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-medium">
                    {row?.isAbsent ? "0" : total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Enter/↓ moves to the next student, ↑ moves back. Totals convert each
          component to the configured subject mark.
        </p>
        <Button type="submit" disabled={pending || disabled}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save marks
        </Button>
      </div>
    </form>
  );
}
