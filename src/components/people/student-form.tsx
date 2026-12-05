"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { saveStudent } from "@/server/actions/people";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type StudentClass = {
  id: string;
  name: string;
  houses: Array<{ id: string; name: string; code: string }>;
};

export type StudentInitial = {
  id?: string;
  code: string;
  roll: number;
  classId: string;
  houseId: string;
  group: string;
  session: string;
  status: string;
  name: string;
  nameBangla: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  guardianMobile: string;
  studentMobile: string;
  dob: string;
  gender: string;
  religion: string;
  bloodGroup: string;
  nid: string;
  birthCertNo: string;
  presentAddress: string;
  permanentAddress: string;
  photoUrl?: string | null;
};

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
  const [classId, setClassId] = useState(
    initial?.classId ?? classes[0]?.id ?? "",
  );
  const currentClass = classes.find((cls) => cls.id === classId);
  const [houseId, setHouseId] = useState(
    initial?.houseId ?? currentClass?.houses[0]?.id ?? "",
  );

  const onClassChange = (value: string) => {
    setClassId(value);
    const cls = classes.find((c) => c.id === value);
    setHouseId(cls?.houses[0]?.id ?? "");
  };

  return (
    <form action={formAction} className="space-y-6">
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

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Academic</CardTitle>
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
              <Field label="Student code" htmlFor="code" hint="Leave blank to auto-generate.">
                <Input
                  id="code"
                  name="code"
                  defaultValue={initial?.code ?? ""}
                  placeholder="STD-2026-0001"
                />
              </Field>
              <Field label="Roll" htmlFor="roll">
                <Input
                  id="roll"
                  name="roll"
                  type="number"
                  min={0}
                  defaultValue={initial?.roll ?? 0}
                />
              </Field>
              <Field label="Group" htmlFor="group">
                <Select id="group" name="group" defaultValue={initial?.group ?? "COMMON"}>
                  <option value="COMMON">Common</option>
                  <option value="SCIENCE">Science</option>
                  <option value="HUMANITIES">Humanities</option>
                  <option value="BUSINESS_STUDIES">Business studies</option>
                </Select>
              </Field>
              <Field label="Session" htmlFor="session">
                <Input
                  id="session"
                  name="session"
                  defaultValue={initial?.session ?? ""}
                  placeholder="2026"
                />
              </Field>
              <Field label="Status" htmlFor="status">
                <Select id="status" name="status" defaultValue={initial?.status ?? "ACTIVE"}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="TC">Transferred (TC)</option>
                </Select>
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personal information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name (English)" htmlFor="name">
                <Input id="name" name="name" defaultValue={initial?.name ?? ""} required />
              </Field>
              <Field label="Full name (Bangla)" htmlFor="nameBangla">
                <Input
                  id="nameBangla"
                  name="nameBangla"
                  defaultValue={initial?.nameBangla ?? ""}
                />
              </Field>
              <Field label="Gender" htmlFor="gender">
                <Select id="gender" name="gender" defaultValue={initial?.gender ?? ""}>
                  <option value="">Not set</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                </Select>
              </Field>
              <Field label="Date of birth" htmlFor="dob">
                <Input
                  id="dob"
                  name="dob"
                  type="date"
                  defaultValue={initial?.dob ?? ""}
                />
              </Field>
              <Field label="Religion" htmlFor="religion">
                <Select id="religion" name="religion" defaultValue={initial?.religion ?? ""}>
                  <option value="">Not set</option>
                  <option value="ISLAM">Islam</option>
                  <option value="HINDUISM">Hinduism</option>
                  <option value="CHRISTIANITY">Christianity</option>
                  <option value="BUDDHISM">Buddhism</option>
                  <option value="OTHERS">Others</option>
                </Select>
              </Field>
              <Field label="Blood group" htmlFor="bloodGroup">
                <Select
                  id="bloodGroup"
                  name="bloodGroup"
                  defaultValue={initial?.bloodGroup ?? ""}
                >
                  <option value="">Not set</option>
                  {[
                    "A_POSITIVE",
                    "A_NEGATIVE",
                    "B_POSITIVE",
                    "B_NEGATIVE",
                    "AB_POSITIVE",
                    "AB_NEGATIVE",
                    "O_POSITIVE",
                    "O_NEGATIVE",
                  ].map((value) => (
                    <option key={value} value={value}>
                      {value.replace("_POSITIVE", "+").replace("_NEGATIVE", "-")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="NID" htmlFor="nid">
                <Input id="nid" name="nid" defaultValue={initial?.nid ?? ""} />
              </Field>
              <Field label="Birth certificate no." htmlFor="birthCertNo">
                <Input
                  id="birthCertNo"
                  name="birthCertNo"
                  defaultValue={initial?.birthCertNo ?? ""}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guardians &amp; contact</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Father's name" htmlFor="fatherName">
                <Input
                  id="fatherName"
                  name="fatherName"
                  defaultValue={initial?.fatherName ?? ""}
                />
              </Field>
              <Field label="Mother's name" htmlFor="motherName">
                <Input
                  id="motherName"
                  name="motherName"
                  defaultValue={initial?.motherName ?? ""}
                />
              </Field>
              <Field label="Guardian name" htmlFor="guardianName">
                <Input
                  id="guardianName"
                  name="guardianName"
                  defaultValue={initial?.guardianName ?? ""}
                />
              </Field>
              <Field label="Guardian mobile" htmlFor="guardianMobile">
                <Input
                  id="guardianMobile"
                  name="guardianMobile"
                  defaultValue={initial?.guardianMobile ?? ""}
                />
              </Field>
              <Field label="Student mobile" htmlFor="studentMobile">
                <Input
                  id="studentMobile"
                  name="studentMobile"
                  defaultValue={initial?.studentMobile ?? ""}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Addresses</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Present address" htmlFor="presentAddress">
                <Textarea
                  id="presentAddress"
                  name="presentAddress"
                  defaultValue={initial?.presentAddress ?? ""}
                />
              </Field>
              <Field label="Permanent address" htmlFor="permanentAddress">
                <Textarea
                  id="permanentAddress"
                  name="permanentAddress"
                  defaultValue={initial?.permanentAddress ?? ""}
                />
              </Field>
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
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
