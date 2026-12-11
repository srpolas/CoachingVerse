"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import { transferAdmissionStudents } from "@/server/actions/admissions-bulk";

type Campaign = { id: string; name: string; className: string };
type ClassChoice = { id: string; name: string; houses: Array<{ id: string; name: string }> };

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Moves the students enrolled through a campaign into another class and
 * section, with their own session. Their portal logins stay as they are.
 */
export function AdmissionTransferForm({
  campaigns,
  classes,
}: {
  campaigns: Campaign[];
  classes: ClassChoice[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    transferAdmissionStudents,
    null,
  );
  const [classId, setClassId] = useState("");
  const target = classes.find((cls) => cls.id === classId);

  return (
    <form action={action} className="max-w-3xl space-y-5">
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{state.success}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Campaign the students came from
          <Select name="campaignId" required>
            <option value="">Choose a campaign…</option>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name} · {campaign.className}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Move them to class
          <Select
            name="targetClassId"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
            required
          >
            <option value="">Choose a class…</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Section
          <Select name="targetHouseId">
            {target ? (
              target.houses.map((house) => (
                <option key={house.id} value={house.id}>
                  {house.name}
                </option>
              ))
            ) : (
              <option value="">Choose a class first</option>
            )}
          </Select>
        </label>
        <label className={labelClass}>
          Session (optional)
          <Input name="session" placeholder="2026-2027" />
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        The students take the next rolls of the target class; their marks and
        fee accounts come with them.
      </p>

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Move the students
      </Button>
    </form>
  );
}
