"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import type { GroupType } from "@prisma/client";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import {
  addStudentSubject,
  removeAllStudentSubjects,
  removeStudentSubject,
} from "@/server/actions/student-subjects";
import type { FormState } from "@/components/forms/record-form";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ActionButton } from "@/components/forms/action-button";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import {
  STUDENT_SUBJECT_TYPES,
  groupLabel,
  type StudentSubjectType,
} from "@/lib/academic";

export type ManagerSubject = { id: string; name: string; code: string | null };

export type ManagerEnrollment = {
  id: string;
  subjectId: string;
  name: string;
  code: string | null;
  type: StudentSubjectType;
};

const TYPE_LABELS: Record<StudentSubjectType, string> = {
  MAJOR: "Major subjects",
  ADDITIONAL: "Additional subjects",
  FOURTH: "4th subject",
};

const GROUPED: StudentSubjectType[] = ["MAJOR", "ADDITIONAL", "FOURTH"];

/**
 * One student's subjects: add a subject with its type, see them grouped by
 * type, remove one or remove all.
 */
export function StudentSubjectManager({
  student,
  available,
  enrolled,
  canEdit,
  fallbackNote,
}: {
  student: {
    id: string;
    code: string;
    name: string;
    roll: number;
    className: string;
    houseName: string | null;
    group: GroupType;
  };
  available: ManagerSubject[];
  enrolled: ManagerEnrollment[];
  canEdit: boolean;
  fallbackNote: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    addStudentSubject,
    null,
  );

  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state, { clearOnSuccess: true });

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Student information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Student ID" value={student.code} />
            <Row label="Name" value={student.name} />
            <Row label="Roll" value={String(student.roll)} />
            <Row label="Class" value={student.className} />
            <Row label="Section" value={student.houseName ?? "—"} />
            <Row label="Group" value={groupLabel(student.group)} />
            <Link
              href={`/students/${student.id}`}
              className="inline-block pt-1 text-sm font-medium text-primary hover:underline"
            >
              Open full profile
            </Link>
          </CardContent>
        </Card>

        {canEdit ? (
          <Card>
            <CardHeader>
              <CardTitle>Add subject</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                ref={formRef}
                action={formAction}
                onSubmit={rememberValues}
                className="space-y-4"
              >
                <input type="hidden" name="studentId" value={student.id} />
                {state?.error ? (
                  <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{" "}
                    {state.error}
                  </p>
                ) : null}
                {state?.success ? (
                  <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{" "}
                    {state.success}
                  </p>
                ) : null}
                <Field
                  label="Subject"
                  htmlFor="addSubject"
                  hint={
                    available.length === 0
                      ? "This class has no subjects yet."
                      : "Choosing a subject the student already has only changes its type."
                  }
                >
                  <Select id="addSubject" name="subjectId" required>
                    <option value="">Select subject</option>
                    {available.map((subject) => {
                      const already = enrolled.find(
                        (row) => row.subjectId === subject.id,
                      );
                      return (
                        <option key={subject.id} value={subject.id}>
                          {subject.code ? `${subject.code} — ` : ""}
                          {subject.name}
                          {already ? " (already enrolled)" : ""}
                        </option>
                      );
                    })}
                  </Select>
                </Field>
                <Field label="Type" htmlFor="addType">
                  <Select id="addType" name="type" required defaultValue="MAJOR">
                    {STUDENT_SUBJECT_TYPES.map((value) => (
                      <option key={value} value={value}>
                        {TYPE_LABELS[value].replace(/ subjects$/, "")}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={pending || available.length === 0}
                >
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Add subject
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card className="xl:col-span-2">
        <CardHeader>
          <CardTitle>Assigned subjects</CardTitle>
          <p className="text-sm text-muted-foreground">
            {enrolled.length === 0
              ? "No subjects assigned yet. The student is treated as taking every subject of the exam."
              : "Only assigned subjects count towards this student's results."}
            {fallbackNote
              ? " No class/group subject assignment is set up, so every subject of the class is offered."
              : ""}
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          {enrolled.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nothing assigned yet.
            </p>
          ) : (
            GROUPED.map((type) => {
              const rows = enrolled.filter((row) => row.type === type);
              if (rows.length === 0) return null;
              return (
                <div key={type}>
                  <h4 className="mb-2 text-sm font-semibold">
                    {TYPE_LABELS[type]} ({rows.length})
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                          <th className="px-4 py-2">#</th>
                          <th className="px-4 py-2">Code</th>
                          <th className="px-4 py-2">Subject</th>
                          {canEdit ? (
                            <th className="px-4 py-2 text-right">Action</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, index) => (
                          <tr
                            key={row.id}
                            className="border-t border-border last:border-0"
                          >
                            <td className="px-4 py-2 tabular-nums">{index + 1}</td>
                            <td className="px-4 py-2 font-medium">
                              {row.code ?? "—"}
                            </td>
                            <td className="px-4 py-2">{row.name}</td>
                            {canEdit ? (
                              <td className="px-4 py-2 text-right">
                                <ActionButton
                                  action={removeStudentSubject}
                                  hidden={{ id: row.id, studentId: student.id }}
                                  confirmText={`Remove ${row.name} from ${student.name}?`}
                                  variant="ghost"
                                  className="h-8 px-2 text-destructive hover:text-destructive"
                                >
                                  Remove
                                </ActionButton>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}

          {canEdit && enrolled.length > 0 ? (
            <div className="flex justify-end">
              <ActionButton
                action={removeAllStudentSubjects}
                hidden={{ studentId: student.id }}
                confirmText={`Remove every subject for ${student.name}?`}
                variant="destructive"
              >
                Remove all subjects
              </ActionButton>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
