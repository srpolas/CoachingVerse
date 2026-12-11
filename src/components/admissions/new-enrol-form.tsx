"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import { newEnrol } from "@/server/actions/admissions-bulk";

export type EnrolCampaign = {
  id: string;
  name: string;
  className: string;
  fee: string;
  houses: Array<{ id: string; name: string }>;
};

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Enrols a walk-in student by hand: picks the campaign, the section, the roll
 * and the session, and creates the student record and portal account.
 */
export function NewEnrolForm({
  campaigns,
  initialCampaignId = "",
}: {
  campaigns: EnrolCampaign[];
  initialCampaignId?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(newEnrol, null);
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const campaign = campaigns.find((row) => row.id === campaignId);

  return (
    <form action={action} className="max-w-4xl space-y-5">
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{state.success}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Campaign
          <Select
            name="campaignId"
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
            required
          >
            <option value="">Choose a campaign…</option>
            {campaigns.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} · {row.className}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClass}>
          Section
          <Select name="houseId" required>
            {campaign ? (
              campaign.houses.map((house) => (
                <option key={house.id} value={house.id}>
                  {house.name}
                </option>
              ))
            ) : (
              <option value="">Choose a campaign first</option>
            )}
          </Select>
        </label>
        <label className={labelClass}>
          Student name
          <Input name="name" required />
        </label>
        <label className={labelClass}>
          Mobile
          <Input name="mobile" required />
        </label>
        <label className={labelClass}>
          Guardian mobile
          <Input name="guardianMobile" />
        </label>
        <label className={labelClass}>
          Group
          <Select name="group" defaultValue="COMMON">
            <option value="COMMON">Common</option>
            <option value="SCIENCE">Science</option>
            <option value="HUMANITIES">Humanities</option>
            <option value="BUSINESS_STUDIES">Business studies</option>
          </Select>
        </label>
        <label className={labelClass}>
          Session
          <Input name="session" placeholder="2026-2027" />
        </label>
        <label className={labelClass}>
          Class roll (blank takes the next)
          <Input name="roll" type="number" min={1} />
        </label>
        <label className={labelClass}>
          Student ID (blank makes one)
          <Input name="studentCode" placeholder="20260001" />
        </label>
      </div>

      <Button type="submit" disabled={pending || !campaignId}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Enrol the student
      </Button>
    </form>
  );
}
