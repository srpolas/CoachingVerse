"use client";

import { useActionState, useRef, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";

const STATUSES = ["PRESENT", "ABSENT", "LATE", "LEAVE"] as const;

export function PersonAttendanceForm({
  action,
  date,
  people,
  label,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  date: string;
  people: Array<{ id: string; name: string; code: string; status: string }>;
  label: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [statuses, setStatuses] = useState<Record<string, string>>(() =>
    Object.fromEntries(people.map((person) => [person.id, person.status])),
  );

  return (
    <form ref={formRef} onSubmit={rememberValues} action={formAction} className="space-y-4">
      <input type="hidden" name="date" value={date} />
      <input
        type="hidden"
        name="rows"
        value={JSON.stringify(
          people.map((person) => ({
            id: person.id,
            status: statuses[person.id] ?? "PRESENT",
          })),
        )}
      />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr className="border-b border-border">
              <th className="h-11 px-3 text-left text-xs font-semibold uppercase text-muted-foreground">
                {label}
              </th>
              {STATUSES.map((status) => (
                <th
                  key={status}
                  className="h-11 px-3 text-center text-xs font-semibold uppercase text-muted-foreground"
                >
                  {status}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2">
                  <p className="font-medium">{person.name}</p>
                  <p className="text-xs text-muted-foreground">{person.code}</p>
                </td>
                {STATUSES.map((status) => (
                  <td key={status} className="px-3 py-2 text-center">
                    <input
                      type="radio"
                      name={`person-${person.id}`}
                      checked={(statuses[person.id] ?? "PRESENT") === status}
                      onChange={() =>
                        setStatuses((prev) => ({ ...prev, [person.id]: status }))
                      }
                      className="h-4 w-4"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save attendance
        </Button>
      </div>
    </form>
  );
}
