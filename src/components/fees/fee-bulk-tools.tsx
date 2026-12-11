"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import type { FormState } from "@/components/forms/record-form";
import {
  batchAssignPackage,
  batchSetFeeLock,
  syncFeeAccounts,
} from "@/server/actions/fees-bulk";

type Option = { value: string; label: string };

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Works on every fee account of a class, section or group at once: give the
 * same package, lock or unlock payments, or create the missing accounts.
 */
export function FeeBulkTools({
  classes,
  sections,
  packages,
}: {
  classes: Option[];
  sections: Array<Option & { classId: string; group?: string }>;
  packages: Option[];
}) {
  const [assignState, assignAction, assigning] = useActionState<FormState, FormData>(
    batchAssignPackage,
    null,
  );
  const [lockState, lockAction, locking] = useActionState<FormState, FormData>(
    batchSetFeeLock,
    null,
  );
  const [syncState, syncAction, syncing] = useActionState<FormState, FormData>(
    syncFeeAccounts,
    null,
  );

  // Ticks are not needed: each form works on the class/section/group chosen in it.
  return (
    <div className="space-y-4">
      {[assignState?.error, lockState?.error, syncState?.error].filter(Boolean).map((message) => (
        <p key={message} className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {message}
        </p>
      ))}
      {[assignState?.success, lockState?.success, syncState?.success].filter(Boolean).map((message) => (
        <p key={message} className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </p>
      ))}

      <div className="grid gap-4 xl:grid-cols-3">
        <form action={assignAction} className="space-y-2 rounded-xl border border-border p-4">
          <p className="text-sm font-semibold">Give a package</p>
          <ScopeFields classes={classes} sections={sections} />
          <label className={labelClass}>
            Package
            <Select name="packageId" required>
              <option value="">Choose a package…</option>
              {packages.map((pkg) => (
                <option key={pkg.value} value={pkg.value}>
                  {pkg.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" name="onlyMissing" className="h-4 w-4" />
            Only students without a package
          </label>
          <Button type="submit" variant="outline" disabled={assigning}>
            {assigning ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Assign to the class
          </Button>
        </form>

        <form action={lockAction} className="space-y-2 rounded-xl border border-border p-4">
          <p className="text-sm font-semibold">Lock or unlock payments</p>
          <ScopeFields classes={classes} sections={sections} />
          <label className={labelClass}>
            Action
            <Select name="locked" defaultValue="true">
              <option value="true">Lock payments</option>
              <option value="false">Unlock payments</option>
            </Select>
          </label>
          <Button type="submit" variant="outline" disabled={locking}>
            {locking ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Apply
          </Button>
        </form>

        <form action={syncAction} className="space-y-2 rounded-xl border border-border p-4">
          <p className="text-sm font-semibold">Create missing accounts</p>
          <p className="text-xs text-muted-foreground">
            Every student of the class gets a fee account, under the class&apos;s
            default package when there is one.
          </p>
          <ScopeFields classes={classes} sections={sections} />
          <Button type="submit" variant="outline" disabled={syncing}>
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create accounts
          </Button>
        </form>
      </div>
    </div>
  );
}

function ScopeFields({
  classes,
  sections,
}: {
  classes: Option[];
  sections: Array<Option & { classId: string }>;
}) {
  return (
    <>
      <label className={labelClass}>
        Class
        <Select name="classId" required>
          <option value="">Choose a class…</option>
          {classes.map((cls) => (
            <option key={cls.value} value={cls.value}>
              {cls.label}
            </option>
          ))}
        </Select>
      </label>
      <label className={labelClass}>
        Section
        <Select name="houseId">
          <option value="">All sections</option>
          {sections.map((section) => (
            <option key={section.value} value={section.value}>
              {section.label}
            </option>
          ))}
        </Select>
      </label>
      <label className={labelClass}>
        Group
        <Select name="group">
          <option value="">All groups</option>
          <option value="SCIENCE">Science</option>
          <option value="HUMANITIES">Humanities</option>
          <option value="BUSINESS_STUDIES">Business studies</option>
        </Select>
      </label>
    </>
  );
}
