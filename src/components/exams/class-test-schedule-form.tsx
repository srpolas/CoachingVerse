"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import type { FormState } from "@/components/forms/record-form";
import { GROUP_OPTIONS, groupLabel } from "@/lib/academic";
import { saveClassTestSchedule, type ScheduleRow } from "@/server/actions/class-test-routines";

export type ScheduleSeed = {
  subjectId: string;
  name: string;
  code: string | null;
  /** "YYYY-MM-DD"; empty when the test has no date yet. */
  testDate: string;
  startTime: string;
  endTime: string;
  roomNo: string;
  teacherId: string;
  fullMark: string;
  passMark: string;
  /** The test this row already has, when the routine was saved before. */
  existingTestId: string;
};

type Row = ScheduleSeed & { selected: boolean };

const inputClass = "h-8 text-xs";

/**
 * The class-test routine as a grid: one row per subject of the class with a
 * date, times, room, teacher and marks. Saving writes every ticked row as a
 * test named after its subject and the routine's name.
 */
export function ClassTestScheduleForm({
  classId,
  examId,
  sections,
  teachers,
  houseId: initialHouse,
  suffix: initialSuffix,
  seeds,
  teacherLocked,
}: {
  classId: string;
  examId: string;
  sections: Array<{ id: string; name: string }>;
  teachers: Array<{ id: string; label: string }>;
  houseId: string;
  suffix: string;
  seeds: ScheduleSeed[];
  /** A teacher always enters tests under their own name. */
  teacherLocked: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveClassTestSchedule,
    null,
  );
  const [rows, setRows] = useState<Row[]>(
    seeds.map((seed) => ({ ...seed, selected: true })),
  );

  const update = (subjectId: string, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.subjectId === subjectId ? { ...row, ...patch } : row)),
    );
  const ticked = rows.filter((row) => row.selected).length;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="examId" value={examId} />
      {/* The rows travel as one field; the scope is read from the controls below. */}
      <input
        type="hidden"
        name="rows"
        value={JSON.stringify(rows)}
      />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{state.success}</p>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Routine name
          <Input name="suffix" defaultValue={initialSuffix} placeholder="CT-1" required className="w-32" />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Section
          <Select name="houseId" defaultValue={initialHouse} className="w-40">
            <option value="">All sections</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Group
          <Select name="group" defaultValue="COMMON" className="w-44">
            {GROUP_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {groupLabel(option.value)}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <Table>
        <THead>
          <TR>
            <TH className="w-10">
              <input
                type="checkbox"
                aria-label="Tick every subject"
                checked={ticked === rows.length && rows.length > 0}
                onChange={(event) =>
                  setRows((current) => current.map((row) => ({ ...row, selected: event.target.checked })))
                }
                className="h-4 w-4"
              />
            </TH>
            <TH>Subject</TH>
            <TH>Date</TH>
            <TH>Start</TH>
            <TH>End</TH>
            <TH>Room</TH>
            <TH>Teacher</TH>
            <TH>Full</TH>
            <TH>Pass</TH>
          </TR>
        </THead>
        <TBody>
          {rows.length === 0 ? (
            <TR>
              <TD colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                This class has no subjects yet.
              </TD>
            </TR>
          ) : (
            rows.map((row) => (
              <TR key={row.subjectId}>
                <TD>
                  <input
                    type="checkbox"
                    aria-label={`Include ${row.name}`}
                    checked={row.selected}
                    onChange={(event) => update(row.subjectId, { selected: event.target.checked })}
                    className="h-4 w-4"
                  />
                </TD>
                <TD className="font-medium">
                  {row.name}
                  {row.code ? (
                    <span className="ml-1 text-xs text-muted-foreground">{row.code}</span>
                  ) : null}
                </TD>
                <TD>
                  <input
                    type="date"
                    aria-label={`Date for ${row.name}`}
                    value={row.testDate}
                    onChange={(event) => update(row.subjectId, { testDate: event.target.value })}
                    className={`${inputClass} w-32 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
                <TD>
                  <input
                    type="time"
                    aria-label={`Start for ${row.name}`}
                    value={row.startTime}
                    onChange={(event) => update(row.subjectId, { startTime: event.target.value })}
                    className={`${inputClass} w-24 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
                <TD>
                  <input
                    type="time"
                    aria-label={`End for ${row.name}`}
                    value={row.endTime}
                    onChange={(event) => update(row.subjectId, { endTime: event.target.value })}
                    className={`${inputClass} w-24 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
                <TD>
                  <input
                    aria-label={`Room for ${row.name}`}
                    value={row.roomNo}
                    onChange={(event) => update(row.subjectId, { roomNo: event.target.value })}
                    placeholder="101"
                    className={`${inputClass} w-20 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
                <TD>
                  <select
                    aria-label={`Teacher for ${row.name}`}
                    value={row.teacherId}
                    disabled={teacherLocked}
                    onChange={(event) => update(row.subjectId, { teacherId: event.target.value })}
                    className={`${inputClass} w-40 rounded-md border border-input bg-background px-2 disabled:opacity-60`}
                  >
                    <option value="">Not set</option>
                    {teachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.label}
                      </option>
                    ))}
                  </select>
                </TD>
                <TD>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`Full mark for ${row.name}`}
                    value={row.fullMark}
                    onChange={(event) => update(row.subjectId, { fullMark: event.target.value })}
                    className={`${inputClass} w-16 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
                <TD>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`Pass mark for ${row.name}`}
                    value={row.passMark}
                    onChange={(event) => update(row.subjectId, { passMark: event.target.value })}
                    className={`${inputClass} w-16 rounded-md border border-input bg-background px-2`}
                  />
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>

      {rows.length > 0 ? (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending || ticked === 0}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save routine
          </Button>
          <span className="text-xs text-muted-foreground">
            {ticked} of {rows.length} subject(s) ticked. An unticked row is left as it is.
          </span>
        </div>
      ) : null}
    </form>
  );
}
