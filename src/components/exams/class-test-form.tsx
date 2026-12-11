"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveClassTest } from "@/server/actions/class-tests";
import type { FormState } from "@/components/forms/record-form";

export type ClassTestFormOption = { id: string; label: string; classId?: string };

export type ClassTestFormInitial = {
  testName: string;
  classId: string;
  houseId: string;
  group: string;
  subjectId: string;
  mainExamId: string;
  testDate: string;
  fullMark: string;
  passMark: string;
  roomNo: string;
  startTime: string;
  endTime: string;
  teacherIds: string[];
};

const BLANK: ClassTestFormInitial = {
  testName: "",
  classId: "",
  houseId: "",
  group: "COMMON",
  subjectId: "",
  mainExamId: "",
  testDate: "",
  fullMark: "20",
  passMark: "8",
  roomNo: "",
  startTime: "",
  endTime: "",
  teacherIds: [],
};

const GROUPS: Array<{ value: string; label: string }> = [
  { value: "COMMON", label: "All groups" },
  { value: "SCIENCE", label: "Science" },
  { value: "HUMANITIES", label: "Humanities" },
  { value: "BUSINESS_STUDIES", label: "Business studies" },
];

/**
 * Create or edit form for a class test. Section, subject and main exam follow
 * the chosen class.
 */
export function ClassTestForm({
  mode,
  action,
  cancelHref,
  classes,
  sections,
  subjects,
  exams,
  teachers,
  initial,
}: {
  mode: "create" | "edit";
  action: typeof saveClassTest;
  cancelHref: string;
  classes: ClassTestFormOption[];
  sections: ClassTestFormOption[];
  subjects: ClassTestFormOption[];
  exams: ClassTestFormOption[];
  teachers: ClassTestFormOption[];
  initial?: Partial<ClassTestFormInitial> & { id?: string };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    null,
  );
  // React resets the form after the action finishes; this keeps the
  // controlled fields in step with their state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);

  const [values, setValues] = useState<ClassTestFormInitial>({
    ...BLANK,
    ...initial,
    teacherIds: initial?.teacherIds ?? [],
  });
  const update = (patch: Partial<ClassTestFormInitial>) =>
    setValues((current) => ({ ...current, ...patch }));

  // A new class brings its own sections, subjects and exams.
  const pickClass = (classId: string) =>
    update({ classId, houseId: "", subjectId: "", mainExamId: "" });

  // A freshly created test should not leave its values behind for the next one.
  useEffect(() => {
    if (mode === "create" && state?.success) {
      setValues({ ...BLANK, teacherIds: [] });
    }
  }, [mode, state?.success]);

  const ofClass = (options: ClassTestFormOption[]) =>
    options.filter((option) => option.classId === values.classId);

  const id = (name: string) => `class-test-${name}`;

  return (
    <form
      ref={formRef}
      onSubmit={rememberValues}
      action={formAction}
      className="max-w-4xl space-y-5"
    >
      {initial?.id ? (
        <input type="hidden" name="id" value={initial.id} />
      ) : null}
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

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Test name" htmlFor={id("testName")}>
          <Input
            id={id("testName")}
            name="testName"
            value={values.testName}
            onChange={(event) => update({ testName: event.target.value })}
            placeholder="CT-1"
            required
          />
        </Field>
        <Field label="Class" htmlFor={id("classId")}>
          <Select
            id={id("classId")}
            name="classId"
            value={values.classId}
            onChange={(event) => pickClass(event.target.value)}
            required
          >
            <option value="">Select a class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Section"
          htmlFor={id("houseId")}
          hint="Leave on “All sections” for a test taken by the whole class."
        >
          <Select
            id={id("houseId")}
            name="houseId"
            value={values.houseId}
            onChange={(event) => update({ houseId: event.target.value })}
          >
            <option value="">All sections</option>
            {ofClass(sections).map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Group" htmlFor={id("group")}>
          <Select
            id={id("group")}
            name="group"
            value={values.group}
            onChange={(event) => update({ group: event.target.value })}
          >
            {GROUPS.map((group) => (
              <option key={group.value} value={group.value}>
                {group.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Subject" htmlFor={id("subjectId")}>
          <Select
            id={id("subjectId")}
            name="subjectId"
            value={values.subjectId}
            onChange={(event) => update({ subjectId: event.target.value })}
            required
          >
            <option value="">Select a subject</option>
            {ofClass(subjects).map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Main exam"
          htmlFor={id("mainExamId")}
          hint="Class tests that feed an exam are averaged into its marked components."
        >
          <Select
            id={id("mainExamId")}
            name="mainExamId"
            value={values.mainExamId}
            onChange={(event) => update({ mainExamId: event.target.value })}
          >
            <option value="">Not linked</option>
            {ofClass(exams).map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Test date" htmlFor={id("testDate")}>
          <Input
            id={id("testDate")}
            name="testDate"
            type="date"
            value={values.testDate}
            onChange={(event) => update({ testDate: event.target.value })}
          />
        </Field>
        <Field label="Room" htmlFor={id("roomNo")}>
          <Input
            id={id("roomNo")}
            name="roomNo"
            value={values.roomNo}
            onChange={(event) => update({ roomNo: event.target.value })}
            placeholder="101"
          />
        </Field>

        <Field label="Full mark" htmlFor={id("fullMark")}>
          <Input
            id={id("fullMark")}
            name="fullMark"
            type="number"
            min={1}
            step="0.01"
            value={values.fullMark}
            onChange={(event) => update({ fullMark: event.target.value })}
            required
          />
        </Field>
        <Field label="Pass mark" htmlFor={id("passMark")}>
          <Input
            id={id("passMark")}
            name="passMark"
            type="number"
            min={0}
            step="0.01"
            value={values.passMark}
            onChange={(event) => update({ passMark: event.target.value })}
            required
          />
        </Field>

        <Field
          label="Starts at"
          htmlFor={id("startTime")}
          hint="Printed on the class-test routine and the sheets."
        >
          <Input
            id={id("startTime")}
            name="startTime"
            type="time"
            value={values.startTime}
            onChange={(event) => update({ startTime: event.target.value })}
          />
        </Field>
        <Field label="Ends at" htmlFor={id("endTime")}>
          <Input
            id={id("endTime")}
            name="endTime"
            type="time"
            value={values.endTime}
            onChange={(event) => update({ endTime: event.target.value })}
          />
        </Field>

        <Field
          label="Teachers"
          htmlFor={id("teacherIds")}
          hint="Hold Ctrl or Shift to pick more than one."
          className="sm:col-span-2"
        >
          <Select id={id("teacherIds")} name="teacherIds" multiple className="h-24">
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {mode === "create" ? "Create class test" : "Save class test"}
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
