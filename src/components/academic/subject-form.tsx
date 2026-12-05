"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { saveSubject } from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ComponentRows,
  type RecordedMarks,
} from "@/components/academic/component-rows";
import {
  GROUP_OPTIONS,
  normalizeNumber,
  type ComponentRow,
} from "@/lib/academic";

export type SubjectFormClass = {
  id: string;
  name: string;
  subjectCount: number;
};

export type SubjectFormSubject = {
  id: string;
  name: string;
  code: string | null;
  classId: string;
};

export type SubjectFormTeacher = { id: string; name: string; code: string };

export type SubjectFormInitial = {
  id: string | null;
  classId: string;
  name: string;
  code: string | null;
  groups: string[];
  bindSubjectId: string | null;
  improveAmount: number;
  numericalOrder: number;
  status: boolean;
  teacherIds: string[];
  components: ComponentRow[];
};

/**
 * Create / edit form for a subject. One save covers the basic fields, the
 * groups, the teachers in charge and the assessment components.
 */
export function SubjectForm({
  initial,
  classes,
  subjects,
  teachers,
  recorded,
  cancelHref,
}: {
  initial: SubjectFormInitial;
  classes: SubjectFormClass[];
  subjects: SubjectFormSubject[];
  teachers: SubjectFormTeacher[];
  recorded?: RecordedMarks;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveSubject,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [classId, setClassId] = useState(initial.classId);
  const [bindSubjectId, setBindSubjectId] = useState(initial.bindSubjectId ?? "");
  const [order, setOrder] = useState(String(initial.numericalOrder));
  const [rows, setRows] = useState<ComponentRow[]>(initial.components);

  // A subject can only be bound to another subject of the same class.
  const bindOptions = subjects.filter(
    (subject) => subject.classId === classId && subject.id !== initial.id,
  );

  const changeClass = (next: string) => {
    setClassId(next);
    setBindSubjectId("");
    if (!initial.id) {
      const count = classes.find((cls) => cls.id === next)?.subjectCount ?? 0;
      setOrder(String(count + 1));
    }
  };

  const serialized = rows.map((row) => ({
    ...row,
    convertTo: normalizeNumber(row.convertTo),
    convertPass: normalizeNumber(row.convertPass),
  }));

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={rememberValues}
      className="space-y-6"
    >
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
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

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Class" htmlFor="classId" className="sm:col-span-2">
              <Select
                id="classId"
                name="classId"
                required
                value={classId}
                onChange={(event) => changeClass(event.target.value)}
              >
                <option value="">Select class</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Subject name" htmlFor="name">
              <Input id="name" name="name" required defaultValue={initial.name} />
            </Field>
            <Field
              label="Subject code"
              htmlFor="code"
              hint="Optional. Must be unique within the class."
            >
              <Input id="code" name="code" defaultValue={initial.code ?? ""} />
            </Field>
            <Field
              label="Numerical order"
              htmlFor="numericalOrder"
              hint="Lower numbers are listed first."
            >
              <Input
                id="numericalOrder"
                name="numericalOrder"
                type="number"
                step={1}
                value={order}
                onChange={(event) => setOrder(event.target.value)}
              />
            </Field>
            <Field
              label="Bound subject"
              htmlFor="bindSubjectId"
              hint="Two papers can be bound so they count as one GPA subject. Only other subjects of this class are listed."
            >
              <Select
                id="bindSubjectId"
                name="bindSubjectId"
                value={bindSubjectId}
                onChange={(event) => setBindSubjectId(event.target.value)}
              >
                <option value="">None</option>
                {bindOptions.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code ? `${subject.code} — ` : ""}
                    {subject.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Improvement fee"
              htmlFor="improveAmount"
              hint="Fee per subject for improvement form fill-up."
            >
              <Input
                id="improveAmount"
                name="improveAmount"
                type="number"
                step="0.01"
                min={0}
                defaultValue={initial.improveAmount}
              />
            </Field>
            <Field
              label="Subject group(s)"
              hint="Select one or more groups (for example Science and Humanities for Home Science). Leave all unchecked when the subject applies to every group."
              className="sm:col-span-2"
            >
              <div className="flex flex-wrap gap-5">
                {GROUP_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    <input
                      type="checkbox"
                      name="groups"
                      value={option.value}
                      defaultChecked={initial.groups.includes(option.value)}
                      className="h-4 w-4"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm font-medium">
              <input
                type="checkbox"
                name="status"
                defaultChecked={initial.status}
                className="h-4 w-4"
              />
              Active
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Assessment components</CardTitle>
            <p className="text-sm text-muted-foreground">
              Raw marks are converted to the subject total. Individual passing
              uses each component&apos;s pass mark.
            </p>
          </CardHeader>
          <CardContent>
            <ComponentRows rows={rows} onChange={setRows} recorded={recorded} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teachers in charge</CardTitle>
          <p className="text-sm text-muted-foreground">
            These teachers can enter marks for the subject.
          </p>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {teachers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active teachers yet.
            </p>
          ) : (
            teachers.map((teacher) => (
              <label
                key={teacher.id}
                className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm"
              >
                <input
                  type="checkbox"
                  name="teacherIds"
                  value={teacher.id}
                  defaultChecked={initial.teacherIds.includes(teacher.id)}
                  className="h-4 w-4"
                />
                {teacher.name}
                <span className="text-xs text-muted-foreground">
                  {teacher.code}
                </span>
              </label>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {initial.id ? "Save subject" : "Create subject"}
        </Button>
        <Link href={cancelHref}>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </Link>
      </div>
    </form>
  );
}
