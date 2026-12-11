"use client";

import { useActionState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import type { FormState } from "@/components/forms/record-form";
import { quickUpdateClassTest } from "@/server/actions/class-test-routines";

export type RoutineRow = {
  id: string;
  subjectName: string;
  subjectCode: string | null;
  testName: string;
  /** "YYYY-MM-DD", or "" when the test has no date. */
  testDate: string;
  startTime: string | null;
  endTime: string | null;
  roomNo: string | null;
  fullMark: string;
  teacherNames: string;
  entered: number;
  roster: number;
  status: boolean;
  editHref: string;
};

const inputClass = "h-8 w-28 text-xs";

/** One test of the routine; its date, times and room can be changed in place. */
function RoutineRowForm({ row }: { row: RoutineRow }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    quickUpdateClassTest,
    null,
  );

  return (
    <TR>
      <TD className="font-medium">{row.subjectName}</TD>
      <TD className="text-muted-foreground">{row.subjectCode ?? "—"}</TD>
      <TD>
        <form action={formAction} className="flex flex-wrap items-center gap-1">
          <input type="hidden" name="id" value={row.id} />
          <Input
            type="date"
            name="testDate"
            defaultValue={row.testDate}
            aria-label={`Date for ${row.subjectName}`}
            className={inputClass}
          />
          <Input
            type="time"
            name="startTime"
            defaultValue={row.startTime ?? ""}
            aria-label={`Start for ${row.subjectName}`}
            className="h-8 w-24 text-xs"
          />
          <Input
            type="time"
            name="endTime"
            defaultValue={row.endTime ?? ""}
            aria-label={`End for ${row.subjectName}`}
            className="h-8 w-24 text-xs"
          />
          <Input
            name="roomNo"
            defaultValue={row.roomNo ?? ""}
            placeholder="Room"
            aria-label={`Room for ${row.subjectName}`}
            className="h-8 w-20 text-xs"
          />
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Save
          </Button>
          {state?.error ? (
            <span className="text-xs text-destructive">{state.error}</span>
          ) : null}
        </form>
      </TD>
      <TD>{row.fullMark}</TD>
      <TD className="text-xs text-muted-foreground">{row.teacherNames || "—"}</TD>
      <TD>
        {row.entered} / {row.roster}
      </TD>
      <TD className="text-right">
        <a
          href={row.editHref}
          className="text-sm font-medium text-primary hover:underline"
        >
          Edit
        </a>
      </TD>
    </TR>
  );
}

/** The class tests of one routine, each with its date, times and room. */
export function ClassTestRoutineTable({ rows }: { rows: RoutineRow[] }) {
  return (
    <Table>
      <THead>
        <TR>
          <TH>Subject</TH>
          <TH>Code</TH>
          <TH>
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> Date · time · room
            </span>
          </TH>
          <TH>Full mark</TH>
          <TH>Teachers</TH>
          <TH>Marks entered</TH>
          <TH />
        </TR>
      </THead>
      <TBody>
        {rows.length === 0 ? (
          <TR>
            <TD colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
              No class test of this routine is linked to the exam. Schedule a
              routine to add some.
            </TD>
          </TR>
        ) : (
          rows.map((row) => <RoutineRowForm key={row.id} row={row} />)
        )}
      </TBody>
    </Table>
  );
}
