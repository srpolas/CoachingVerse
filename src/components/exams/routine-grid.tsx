"use client";

import { useActionState, useRef } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { toDateInputValue } from "@/lib/utils";
import { saveRoutineGrid } from "@/server/actions/exam-documents";

export type RoutineGridRow = {
  subjectId: string;
  name: string;
  code: string | null;
  /** The arrangement for the whole class; null when the subject has no date yet. */
  date: Date | null;
  startTime: string | null;
  endTime: string | null;
  roomNo: string | null;
};

/**
 * One row per exam subject: its date, times and room. Saving writes every row
 * at once; a row cleared back to empty removes that subject's date.
 */
export function RoutineGridForm({
  examId,
  rows,
}: {
  examId: string;
  rows: RoutineGridRow[];
}) {
  const [state, formAction, pending] = useActionState(saveRoutineGrid, null);
  // React resets the form after the action; put back what was typed on a
  // rejected save.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={rememberValues}
      className="space-y-4"
    >
      <input type="hidden" name="examId" value={examId} />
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

      <Table>
        <THead>
          <TR>
            <TH>Subject</TH>
            <TH>Code</TH>
            <TH>Date</TH>
            <TH>Start</TH>
            <TH>End</TH>
            <TH>Room</TH>
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 ? (
            <TR>
              <TD colSpan={6} className="text-center text-muted-foreground">
                This exam has no subjects yet. Add subjects on the exam page
                first.
              </TD>
            </TR>
          ) : (
            rows.map((row) => (
              <TR key={row.subjectId}>
                <TD className="font-medium">{row.name}</TD>
                <TD className="text-muted-foreground">{row.code ?? "—"}</TD>
                <TD>
                  <Input
                    type="date"
                    name={`date.${row.subjectId}`}
                    defaultValue={toDateInputValue(row.date)}
                    aria-label={`Date for ${row.name}`}
                    className="w-36"
                  />
                </TD>
                <TD>
                  <Input
                    type="time"
                    name={`start.${row.subjectId}`}
                    defaultValue={row.startTime ?? ""}
                    aria-label={`Start time for ${row.name}`}
                    className="w-28"
                  />
                </TD>
                <TD>
                  <Input
                    type="time"
                    name={`end.${row.subjectId}`}
                    defaultValue={row.endTime ?? ""}
                    aria-label={`End time for ${row.name}`}
                    className="w-28"
                  />
                </TD>
                <TD>
                  <Input
                    name={`room.${row.subjectId}`}
                    defaultValue={row.roomNo ?? ""}
                    placeholder="101"
                    aria-label={`Room for ${row.name}`}
                    className="w-24"
                  />
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>

      {rows.length > 0 ? (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save dates
          </Button>
          <p className="text-xs text-muted-foreground">
            The date and times are printed on the routine, admit cards and
            attendance sheets.
          </p>
        </div>
      ) : null}
    </form>
  );
}
