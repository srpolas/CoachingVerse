"use client";

import { useEffect, useActionState, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import {
  bulkAssignStudentSubjects,
  removeAllStudentSubjects,
} from "@/server/actions/student-subjects";
import type { FormState } from "@/components/forms/record-form";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { ActionButton } from "@/components/forms/action-button";
import { STUDENT_SUBJECT_TYPES, type StudentSubjectType } from "@/lib/academic";
import { cn } from "@/lib/utils";

export type BoardSubject = { id: string; name: string; code: string | null };

export type BoardStudent = {
  id: string;
  code: string;
  name: string;
  roll: number;
  subjects: Array<{ subjectId: string; subjectName: string; type: string }>;
};

export const SUBJECT_TYPE_LABELS: Record<StudentSubjectType, string> = {
  MAJOR: "Major",
  FOURTH: "Fourth subject",
  ADDITIONAL: "Additional",
};

const GROUP_FILTERS: Array<[string, string]> = [
  ["COMMON", "Common"],
  ["SCIENCE", "Science"],
  ["HUMANITIES", "Humanities"],
  ["BUSINESS_STUDIES", "Business studies"],
];

function names(student: BoardStudent, type: string): string {
  return student.subjects
    .filter((row) => row.type === type)
    .map((row) => row.subjectName)
    .join(", ");
}

/**
 * Bulk student-subject assignment: filter a class by section and group, tick
 * students on the left and subjects on the right, pick one assignment type.
 */
export function StudentSubjectBoard({
  students,
  subjects,
  filters,
  classes,
  houses,
  canEdit,
}: {
  students: BoardStudent[];
  subjects: BoardSubject[];
  filters: { classId: string; houseId: string; group: string };
  classes: Array<{ id: string; name: string }>;
  houses: Array<{ id: string; name: string }>;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    bulkAssignStudentSubjects,
    null,
  );
  // React would reset the form once the action finishes; keep the ticks and
  // the type in step with state instead.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [subjectPicked, setSubjectPicked] = useState<Set<string>>(() => new Set());
  const [type, setType] = useState<StudentSubjectType>("MAJOR");

  // A new filter or a changed list invalidates the current selection.
  useEffect(() => {
    setPicked(new Set());
    setSubjectPicked(new Set());
  }, [filters.classId, filters.houseId, filters.group, students, subjects]);

  useEffect(() => {
    if (state?.success) {
      setPicked(new Set());
      setSubjectPicked(new Set());
    }
  }, [state?.success]);

  const applyFilter = (next: {
    classId: string;
    houseId: string;
    group: string;
  }) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    router.push(query ? `/student-subjects?${query}` : "/student-subjects");
  };

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSubject = (id: string) =>
    setSubjectPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allPicked = students.length > 0 && students.every((s) => picked.has(s.id));
  const allSubjectsPicked =
    subjects.length > 0 && subjects.every((s) => subjectPicked.has(s.id));

  return (
    <div className="space-y-6">
      <form
        className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          applyFilter({
            classId: String(data.get("classId") ?? ""),
            houseId: String(data.get("houseId") ?? ""),
            group: String(data.get("group") ?? ""),
          });
        }}
      >
        <Field label="Class" htmlFor="filterClass">
          <Select
            id="filterClass"
            name="classId"
            defaultValue={filters.classId}
            onChange={(event) =>
              applyFilter({ classId: event.target.value, houseId: "", group: "" })
            }
          >
            <option value="">Select class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Section" htmlFor="filterHouse">
          <Select
            key={filters.classId}
            id="filterHouse"
            name="houseId"
            defaultValue={filters.houseId}
          >
            <option value="">All sections</option>
            {houses.map((house) => (
              <option key={house.id} value={house.id}>
                {house.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Group" htmlFor="filterGroup">
          <Select id="filterGroup" name="group" defaultValue={filters.group}>
            <option value="">All groups</option>
            {GROUP_FILTERS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end">
          <Button type="submit" variant="outline" className="w-full">
            Find students
          </Button>
        </div>
      </form>

      {!filters.classId ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Select a class to list its students and subjects.
        </p>
      ) : (
        <form ref={formRef} onSubmit={rememberValues} action={formAction} className="space-y-4">
          <input
            type="hidden"
            name="studentIds"
            value={JSON.stringify([...picked])}
          />
          <input
            type="hidden"
            name="subjectIds"
            value={JSON.stringify([...subjectPicked])}
          />
          <input type="hidden" name="type" value={type} />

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

          <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all students"
                        className="h-4 w-4"
                        checked={allPicked}
                        onChange={() =>
                          setPicked(allPicked ? new Set() : new Set(students.map((s) => s.id)))
                        }
                      />
                    </th>
                    <th className="px-4 py-3">Roll</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Major subjects</th>
                    <th className="px-4 py-3">Additional subject</th>
                    <th className="px-4 py-3">4th subject</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-muted-foreground"
                      >
                        No students match this filter.
                      </td>
                    </tr>
                  ) : (
                    students.map((student) => (
                      <tr
                        key={student.id}
                        onClick={() => toggle(student.id)}
                        className={cn(
                          "cursor-pointer border-t border-border transition-colors hover:bg-muted/40",
                          picked.has(student.id) && "bg-emerald-50",
                        )}
                      >
                        <td
                          className="px-4 py-3"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${student.name}`}
                            className="h-4 w-4"
                            checked={picked.has(student.id)}
                            onChange={() => toggle(student.id)}
                          />
                        </td>
                        <td className="px-4 py-3 tabular-nums">{student.roll}</td>
                        <td className="px-4 py-3 font-medium">{student.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {student.code}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {names(student, "MAJOR") || "-"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {names(student, "ADDITIONAL") || "-"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {names(student, "FOURTH") || "-"}
                        </td>
                        <td
                          className="px-4 py-3"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-2">
                            <Badge tone="success">{student.subjects.length}</Badge>
                            <Link
                              href={`/student-subjects/${student.id}`}
                              className="text-sm font-medium text-primary hover:underline"
                            >
                              Subjects
                            </Link>
                            {canEdit && student.subjects.length > 0 ? (
                              <ActionButton
                                action={removeAllStudentSubjects}
                                hidden={{ studentId: student.id }}
                                confirmText={`Remove all subjects for ${student.name}?`}
                                variant="ghost"
                                className="h-8 px-2 text-destructive hover:text-destructive"
                                title="Remove all subjects"
                              >
                                Remove all
                              </ActionButton>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <aside className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Subjects</h3>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={allSubjectsPicked}
                      onChange={() =>
                        setSubjectPicked(
                          allSubjectsPicked
                            ? new Set()
                            : new Set(subjects.map((s) => s.id)),
                        )
                      }
                    />
                    Select all
                  </label>
                </div>
                <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
                  {subjects.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      This class has no active subjects.
                    </p>
                  ) : (
                    subjects.map((subject) => (
                      <label
                        key={subject.id}
                        className="flex items-start gap-2 rounded-lg border border-border p-2 text-sm hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4"
                          checked={subjectPicked.has(subject.id)}
                          onChange={() => toggleSubject(subject.id)}
                        />
                        <span>
                          {subject.name}
                          <span className="block text-xs text-muted-foreground">
                            {subject.code ?? "No code"}
                          </span>
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
                <Field label="Assignment type" htmlFor="assignType">
                  <Select
                    id="assignType"
                    value={type}
                    onChange={(event) =>
                      setType(event.target.value as StudentSubjectType)
                    }
                  >
                    {STUDENT_SUBJECT_TYPES.map((value) => (
                      <option key={value} value={value}>
                        {SUBJECT_TYPE_LABELS[value]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <p className="text-xs text-muted-foreground">
                  The chosen subjects are added to every ticked student. A
                  subject the student already has only changes type.
                </p>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    !canEdit ||
                    pending ||
                    picked.size === 0 ||
                    subjectPicked.size === 0
                  }
                >
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Assign {subjectPicked.size} subject
                  {subjectPicked.size === 1 ? "" : "s"} to {picked.size} student
                  {picked.size === 1 ? "" : "s"}
                </Button>
              </div>
            </aside>
          </div>
        </form>
      )}
    </div>
  );
}
