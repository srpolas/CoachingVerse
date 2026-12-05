"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { saveStudent } from "@/server/actions/people";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type StudentClass = {
  id: string;
  name: string;
  houses: Array<{ id: string; name: string; code: string }>;
};

/** Every profile column keyed by its form field name; all optional. */
export type StudentInitial = Record<string, string | null | undefined> & {
  id?: string;
  photoUrl?: string | null;
};

const GENDERS: Array<[string, string]> = [
  ["MALE", "Male"],
  ["FEMALE", "Female"],
];
const RELIGIONS: Array<[string, string]> = [
  ["ISLAM", "Islam"],
  ["HINDUISM", "Hinduism"],
  ["CHRISTIANITY", "Christianity"],
  ["BUDDHISM", "Buddhism"],
  ["OTHERS", "Others"],
];
const BLOOD_GROUPS = [
  "A_POSITIVE",
  "A_NEGATIVE",
  "B_POSITIVE",
  "B_NEGATIVE",
  "AB_POSITIVE",
  "AB_NEGATIVE",
  "O_POSITIVE",
  "O_NEGATIVE",
];
const GROUPS: Array<[string, string]> = [
  ["COMMON", "Common"],
  ["SCIENCE", "Science"],
  ["HUMANITIES", "Humanities"],
  ["BUSINESS_STUDIES", "Business studies"],
];

type Initial = Record<string, string | null | undefined>;

function TextField({
  name,
  label,
  initial,
  type = "text",
  hint,
  step,
  required,
}: {
  name: string;
  label: string;
  initial?: Initial;
  type?: string;
  hint?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} htmlFor={name} hint={hint}>
      <Input
        id={name}
        name={name}
        type={type}
        step={step}
        required={required}
        defaultValue={initial?.[name] ?? ""}
      />
    </Field>
  );
}

function SelectField({
  name,
  label,
  initial,
  options,
  fallback = "",
  hint,
  required,
  value,
  onChange,
}: {
  name: string;
  label: string;
  initial?: Initial;
  options: Array<[string, string]>;
  fallback?: string;
  hint?: string;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <Field label={label} htmlFor={name} hint={hint}>
      <Select
        id={name}
        name={name}
        required={required}
        value={value}
        defaultValue={value === undefined ? (initial?.[name] ?? fallback) : undefined}
        onChange={(event) => onChange?.(event.target.value)}
      >
        {fallback === "" && !required ? <option value="">Not set</option> : null}
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </Select>
    </Field>
  );
}

const ADDRESS_PARTS: Array<[string, string]> = [
  ["Village", "Village / house"],
  ["PostOffice", "Post office"],
  ["Thana", "Thana / upazila"],
  ["District", "District"],
  ["HoldingNumber", "Holding number"],
];

function AddressFields({
  prefix,
  initial,
  disabled,
}: {
  prefix: "present" | "permanent";
  initial?: Initial;
  disabled?: boolean;
}) {
  return (
    <>
      {ADDRESS_PARTS.map(([suffix, label]) => (
        <Field key={suffix} label={label} htmlFor={`${prefix}${suffix}`}>
          <Input
            id={`${prefix}${suffix}`}
            name={`${prefix}${suffix}`}
            disabled={disabled}
            defaultValue={initial?.[`${prefix}${suffix}`] ?? ""}
          />
        </Field>
      ))}
    </>
  );
}

export function StudentForm({
  action,
  classes,
  initial,
  submitLabel = "Save student",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  classes: StudentClass[];
  initial?: StudentInitial;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state, {
    clearOnSuccess: !initial?.id,
  });
  const [classId, setClassId] = useState(
    initial?.classId ?? classes[0]?.id ?? "",
  );
  const currentClass = classes.find((cls) => cls.id === classId);
  const [houseId, setHouseId] = useState(
    initial?.houseId ?? currentClass?.houses[0]?.id ?? "",
  );
  const [sameAsPresent, setSameAsPresent] = useState(false);

  const onClassChange = (value: string) => {
    setClassId(value);
    const cls = classes.find((c) => c.id === value);
    setHouseId(cls?.houses[0]?.id ?? "");
  };

  return (
    <form ref={formRef} onSubmit={rememberValues} action={formAction} className="space-y-6">
      {initial?.id ? <input type="hidden" name="id" value={initial.id} /> : null}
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

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Class information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Class" htmlFor="classId">
                <Select
                  id="classId"
                  name="classId"
                  value={classId}
                  onChange={(e) => onClassChange(e.target.value)}
                  required
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Section" htmlFor="houseId">
                <Select
                  id="houseId"
                  name="houseId"
                  value={houseId}
                  onChange={(e) => setHouseId(e.target.value)}
                  required
                >
                  {currentClass?.houses.map((house) => (
                    <option key={house.id} value={house.id}>
                      {house.name} ({house.code})
                    </option>
                  ))}
                </Select>
              </Field>
              <TextField
                name="code"
                label="Student ID"
                initial={initial}
                hint="Leave blank to auto-generate. This is the portal username."
              />
              <TextField name="roll" label="Roll" initial={initial} type="number" />
              <SelectField name="group" label="Group" initial={initial} options={GROUPS} fallback="COMMON" />
              <TextField name="session" label="Session" initial={initial} />
              <SelectField
                name="status"
                label="Status"
                initial={initial}
                fallback="ACTIVE"
                options={[
                  ["ACTIVE", "Active"],
                  ["INACTIVE", "Inactive"],
                  ["TC", "Transferred (TC)"],
                ]}
              />
              <TextField name="email" label="Email" initial={initial} type="email" />
              <TextField name="previousInstituteName" label="Previous institute" initial={initial} />
              <TextField name="classRegistrationNumber" label="Class registration no." initial={initial} />
              <TextField name="boardRegistration" label="Board registration" initial={initial} />
              <TextField name="boardRoll" label="Board roll" initial={initial} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personal information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <TextField name="name" label="Full name (English)" initial={initial} required />
              <TextField name="nameBangla" label="Full name (Bangla)" initial={initial} />
              <TextField name="nickName" label="Nickname" initial={initial} />
              <TextField name="dob" label="Date of birth" initial={initial} type="date" />
              <SelectField name="gender" label="Gender" initial={initial} options={GENDERS} />
              <SelectField name="bloodGroup" label="Blood group" initial={initial}
                options={BLOOD_GROUPS.map((g) => [g, g.replace("_POSITIVE", "+").replace("_NEGATIVE", "-")])}
              />
              <SelectField name="religion" label="Religion" initial={initial} options={RELIGIONS} />
              <TextField name="nid" label="NID" initial={initial} />
              <TextField name="birthCertNo" label="Birth certificate no." initial={initial} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Parents &amp; guardian</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <TextField name="fatherName" label="Father's name" initial={initial} />
              <TextField name="fatherNameBangla" label="Father's name (Bangla)" initial={initial} />
              <TextField name="fatherNid" label="Father's NID" initial={initial} />
              <TextField name="fatherOccupation" label="Father's occupation" initial={initial} />
              <TextField name="fatherMobile" label="Father's mobile" initial={initial} />
              <TextField name="motherName" label="Mother's name" initial={initial} />
              <TextField name="motherNameBangla" label="Mother's name (Bangla)" initial={initial} />
              <TextField name="motherNid" label="Mother's NID" initial={initial} />
              <TextField name="motherOccupation" label="Mother's occupation" initial={initial} />
              <TextField name="motherMobile" label="Mother's mobile" initial={initial} />
              <TextField name="guardianName" label="Guardian name" initial={initial} />
              <TextField
                name="guardianMobile"
                label="Guardian mobile"
                initial={initial}
                hint="Initial portal password for new students."
              />
              <TextField name="studentMobile" label="Student mobile" initial={initial} />
              <TextField
                name="familyYearlyIncome"
                label="Family yearly income"
                initial={initial}
                type="number"
                step="0.01"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Public exam information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <TextField name="publicExamName" label="Exam name" initial={initial} />
              <SelectField name="publicExamGroup" label="Group" initial={initial} options={GROUPS} />
              <TextField name="publicExamRoll" label="Roll" initial={initial} />
              <TextField name="publicExamRegistration" label="Registration no." initial={initial} />
              <TextField name="publicExamSession" label="Session" initial={initial} />
              <TextField name="publicExamPassingYear" label="Passing year" initial={initial} />
              <TextField name="publicExamGpa" label="GPA" initial={initial} />
              <TextField name="publicExamGrade" label="Grade" initial={initial} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Present address</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <AddressFields prefix="present" initial={initial} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Permanent address</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  name="sameAsPresent"
                  checked={sameAsPresent}
                  onChange={(event) => setSameAsPresent(event.target.checked)}
                  className="h-4 w-4 rounded border-input"
                />
                Same as present address
              </label>
              <AddressFields prefix="permanent" initial={initial} disabled={sameAsPresent} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Photo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {initial?.photoUrl ? (
                <img
                  src={initial.photoUrl}
                  alt=""
                  className="h-28 w-28 rounded-xl border border-border object-cover"
                />
              ) : null}
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
                className="block w-full rounded-lg border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm"
              />
              <p className="text-xs text-muted-foreground">
                JPEG/PNG/WebP up to 5 MB. Photos are cropped to 300×300.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitLabel}
              </Button>
              <Link href="/students" className="block">
                <Button type="button" variant="outline" className="w-full">
                  Back to students
                </Button>
              </Link>
              <p className="text-xs text-muted-foreground">
                Every student gets a portal account. Username = student ID,
                initial password = guardian mobile. They can change it after
                signing in.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
