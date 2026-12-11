"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import { saveExamStudents } from "@/server/actions/exam-tools";

export type PickableStudent = {
  id: string;
  code: string;
  name: string;
  roll: number;
  houseName: string;
};

/**
 * Chooses the students who sit a model test. A test with nobody chosen takes
 * the whole class, so the form can also be cleared.
 */
export function ModelTestStudentPicker({
  examId,
  students,
  enrolled,
}: {
  examId: string;
  students: PickableStudent[];
  enrolled: string[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveExamStudents,
    null,
  );
  const [picked, setPicked] = useState<string[]>(enrolled);
  const [query, setQuery] = useState("");

  const visible = students.filter((student) =>
    `${student.name} ${student.code} ${student.roll}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((row) => row !== id) : [...current, id],
    );
  const allPicked = students.length > 0 && picked.length === students.length;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="examId" value={examId} />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {state.success}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find by name, code or roll…"
          className="w-64"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPicked(allPicked ? [] : students.map((student) => student.id))}
        >
          {allPicked ? "Clear all" : "Choose everyone"}
        </Button>
        <span className="text-xs text-muted-foreground">
          {picked.length} of {students.length} chosen
          {picked.length === 0 ? " · nobody chosen means the whole class" : ""}
        </span>
      </div>

      <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted/80 backdrop-blur">
            <tr>
              <th className="w-10 px-3 py-2" />
              <th className="px-3 py-2 text-left">Roll</th>
              <th className="px-3 py-2 text-left">Student</th>
              <th className="px-3 py-2 text-left">ID</th>
              <th className="px-3 py-2 text-left">Section</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((student) => (
              <tr key={student.id} className="border-t border-border/60">
                <td className="px-3 py-1.5">
                  <input
                    type="checkbox"
                    name="studentIds"
                    value={student.id}
                    checked={picked.includes(student.id)}
                    onChange={() => toggle(student.id)}
                    aria-label={`Choose ${student.name}`}
                    className="h-4 w-4"
                  />
                </td>
                <td className="px-3 py-1.5">{student.roll}</td>
                <td className="px-3 py-1.5 font-medium">{student.name}</td>
                <td className="px-3 py-1.5 text-muted-foreground">{student.code}</td>
                <td className="px-3 py-1.5">{student.houseName}</td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  No student matches “{query}”.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save the student list
      </Button>
    </form>
  );
}
