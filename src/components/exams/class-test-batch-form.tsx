"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import { GROUP_OPTIONS, groupLabel } from "@/lib/academic";
import { calendarDateInput } from "@/lib/utils";
import { batchCreateClassTests } from "@/server/actions/class-test-routines";

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Creates one class test per ticked subject, all at once: every test takes
 * the same date, times, room and marks and is named after its subject plus a
 * suffix such as "CT-1".
 */
export function ClassTestBatchForm({
  classes,
  exams,
  sections,
  subjects,
  teachers,
  teacherLocked,
}: {
  classes: Array<{ id: string; label: string }>;
  exams: Array<{ id: string; label: string; classId: string }>;
  sections: Array<{ id: string; label: string; classId: string }>;
  subjects: Array<{ id: string; label: string; classId: string; teachers: string }>;
  teachers: Array<{ id: string; label: string }>;
  /** A teacher always enters tests under their own name. */
  teacherLocked: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    batchCreateClassTests,
    null,
  );
  const [classId, setClassId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const examsOfClass = exams.filter((exam) => exam.classId === classId);
  const sectionsOfClass = sections.filter((section) => section.classId === classId);
  const subjectsOfClass = subjects.filter((subject) => subject.classId === classId);

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((row) => row !== id) : [...current, id],
    );

  return (
    <form action={formAction} className="max-w-4xl space-y-5">
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{state.success}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Class
          <Select
            name="classId"
            value={classId}
            onChange={(event) => {
              setClassId(event.target.value);
              setPicked([]);
            }}
            required
          >
            <option value="">Select a class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Exam the tests feed
          <Select name="mainExamId" required>
            <option value="">Select an exam</option>
            {examsOfClass.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Section
          <Select name="houseId">
            <option value="">All sections</option>
            {sectionsOfClass.map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Group
          <Select name="group" defaultValue="COMMON">
            {GROUP_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {groupLabel(option.value)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Name after the subject
          <Input name="suffix" defaultValue="CT-1" placeholder="CT-1" required />
        </label>
        <label className={labelClass}>
          Test date
          <Input name="testDate" type="date" defaultValue={calendarDateInput()} />
        </label>
        <label className={labelClass}>
          Starts at
          <Input name="startTime" type="time" defaultValue="10:00" />
        </label>
        <label className={labelClass}>
          Ends at
          <Input name="endTime" type="time" defaultValue="10:45" />
        </label>
        <label className={labelClass}>
          Room
          <Input name="roomNo" placeholder="101" />
        </label>
        <label className={labelClass}>
          Full mark
          <Input name="fullMark" type="number" min={0} step="0.01" defaultValue={20} required />
        </label>
        <label className={labelClass}>
          Pass mark
          <Input name="passMark" type="number" min={0} step="0.01" defaultValue={8} required />
        </label>
      </div>

      {teacherLocked ? null : (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Teachers (hold Ctrl or Shift to pick more than one)
            <Select name="teacherIds" multiple size={5}>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-start gap-2 text-sm font-medium">
            <input type="checkbox" name="autoAssign" className="mt-1 h-4 w-4" />
            <span>
              Use each subject&apos;s own teachers
              <span className="block font-normal text-xs text-muted-foreground">
                When a subject has teachers assigned, the test takes them
                instead of the teachers chosen here.
              </span>
            </span>
          </label>
        </div>
      )}

      <fieldset className="rounded-xl border border-border bg-muted/20 p-4">
        <legend className="px-1 text-sm font-medium">Subjects</legend>
        {classId === "" ? (
          <p className="text-xs text-muted-foreground">Select a class to list its subjects.</p>
        ) : subjectsOfClass.length === 0 ? (
          <p className="text-xs text-muted-foreground">This class has no subjects yet.</p>
        ) : (
          <ul className="grid gap-1 sm:grid-cols-2">
            {subjectsOfClass.map((subject) => (
              <li key={subject.id}>
                <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    name="subjectIds"
                    value={subject.id}
                    checked={picked.includes(subject.id)}
                    onChange={() => toggle(subject.id)}
                    className="h-4 w-4"
                  />
                  <span className="truncate">{subject.label}</span>
                  {subject.teachers ? (
                    <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">
                      {subject.teachers}
                    </span>
                  ) : null}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <Button type="submit" disabled={pending || picked.length === 0}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Create {picked.length > 0 ? `${picked.length} class test${picked.length === 1 ? "" : "s"}` : "class tests"}
      </Button>
    </form>
  );
}
