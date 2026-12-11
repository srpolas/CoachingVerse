"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import {
  saveDigitalAttendance,
  saveSubjectAttendance,
} from "@/server/actions/attendance";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Student = {
  id: string;
  code: string;
  name: string;
  roll: number;
  status: string;
};

const STATUS_OPTIONS = ["PRESENT", "ABSENT", "LATE", "LEAVE"] as const;

export function AttendanceGrid({
  classId,
  date,
  students,
  subjectId,
  period,
}: {
  classId: string;
  date: string;
  students: Student[];
  /** With a subject the sheet is one period's attendance, not the whole day. */
  subjectId?: string;
  period?: number | null;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    subjectId ? saveSubjectAttendance : saveDigitalAttendance,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [statuses, setStatuses] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.map((student) => [student.id, student.status])),
  );
  const [query, setQuery] = useState("");

  const filtered = useMemo(
    () =>
      students.filter(
        (student) =>
          student.name.toLowerCase().includes(query.toLowerCase()) ||
          student.code.toLowerCase().includes(query.toLowerCase()) ||
          String(student.roll).includes(query),
      ),
    [students, query],
  );

  const setAll = (status: string) => {
    setStatuses(Object.fromEntries(students.map((student) => [student.id, status])));
  };

  const summary = students.reduce(
    (acc, student) => {
      const status = statuses[student.id] ?? "ABSENT";
      acc[status] = (acc[status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="date" value={date} />
      {subjectId ? <input type="hidden" name="subjectId" value={subjectId} /> : null}
      {period ? <input type="hidden" name="period" value={period} /> : null}
      <input
        type="hidden"
        name="rows"
        value={JSON.stringify(
          students.map((student) => ({
            studentId: student.id,
            status: statuses[student.id] ?? "ABSENT",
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

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search student…"
          className="h-9 w-52 rounded-lg border border-input bg-background px-3 text-sm"
        />
        <Button type="button" size="sm" variant="outline" onClick={() => setAll("PRESENT")}>
          Mark all present
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setAll("ABSENT")}>
          Mark all absent
        </Button>
        <span className="text-xs text-muted-foreground">
          {summary.PRESENT ?? 0} present · {summary.ABSENT ?? 0} absent ·{" "}
          {summary.LATE ?? 0} late · {summary.LEAVE ?? 0} leave
        </span>
      </div>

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
              {STATUS_OPTIONS.map((status) => (
                <th
                  key={status}
                  className="h-11 px-2 text-center text-xs font-semibold uppercase text-muted-foreground"
                >
                  {status}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((student) => {
              const current = statuses[student.id] ?? "ABSENT";
              return (
                <tr
                  key={student.id}
                  className={cn(
                    "cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-muted/40",
                    current === "ABSENT" && "bg-rose-50/40",
                    current === "PRESENT" && "bg-emerald-50/40",
                  )}
                  onClick={() =>
                    setStatuses((prev) => ({
                      ...prev,
                      [student.id]: current === "PRESENT" ? "ABSENT" : "PRESENT",
                    }))
                  }
                >
                  <td className="px-3 py-2 text-muted-foreground">{student.roll}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{student.name}</p>
                    <p className="text-xs text-muted-foreground">{student.code}</p>
                  </td>
                  {STATUS_OPTIONS.map((status) => (
                    <td key={status} className="px-2 py-2 text-center">
                      <input
                        type="radio"
                        name={`status-${student.id}`}
                        checked={current === status}
                        onChange={() =>
                          setStatuses((prev) => ({ ...prev, [student.id]: status }))
                        }
                        onClick={(event) => event.stopPropagation()}
                        className="h-4 w-4"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Click a row to toggle present/absent. Radio buttons allow late or leave.
        </p>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save attendance
        </Button>
      </div>
    </form>
  );
}
