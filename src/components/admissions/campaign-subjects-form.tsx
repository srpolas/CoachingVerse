"use client";

import { useActionState } from "react";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/components/forms/record-form";
import { saveCampaignSubjects } from "@/server/actions/admissions-bulk";

/** The subjects an applicant can ask for; the list replaces the old one. */
export function CampaignSubjectsForm({
  campaignId,
  subjects,
  chosen,
}: {
  campaignId: string;
  subjects: Array<{ id: string; name: string }>;
  chosen: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveCampaignSubjects,
    null,
  );
  const [picked, setPicked] = useState<string[]>(chosen);
  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((row) => row !== id) : [...current, id],
    );

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{state.success}</p>
      ) : null}
      {subjects.length === 0 ? (
        <p className="text-sm text-muted-foreground">The class has no subjects yet.</p>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-3">
          {subjects.map((subject) => (
            <li key={subject.id}>
              <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  name="subjectIds"
                  value={subject.id}
                  checked={picked.includes(subject.id)}
                  onChange={() => toggle(subject.id)}
                  className="h-4 w-4"
                />
                {subject.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save the subject list
      </Button>
    </form>
  );
}
