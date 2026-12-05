"use client";

import { useActionState, useRef, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { savePermissions } from "@/server/actions/users";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MatrixRow = {
  moduleKey: string;
  label: string;
  group: string;
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export function PermissionMatrix({
  role,
  initial,
  readOnly,
}: {
  role: string;
  initial: MatrixRow[];
  readOnly?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    savePermissions,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [rows, setRows] = useState(initial);

type BoolKey = "canView" | "canAdd" | "canEdit" | "canDelete";

  const toggle = (moduleKey: string, key: BoolKey) => {
    if (readOnly) return;
    setRows((current) =>
      current.map((row) => {
        if (row.moduleKey !== moduleKey) return row;
        const next: MatrixRow = { ...row };
        if (key === "canView") {
          next.canView = !row.canView;
          if (!next.canView) {
            next.canAdd = false;
            next.canEdit = false;
            next.canDelete = false;
          }
        } else {
          const value = !row[key];
          next[key] = value;
          if (value) next.canView = true;
        }
        return next;
      }),
    );
  };

  const groups = Array.from(new Set(rows.map((row) => row.group)));

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="space-y-4">
      <input type="hidden" name="role" value={role} />
      <input
        type="hidden"
        name="permissions"
        value={JSON.stringify(
          rows.map((row) => ({
            moduleKey: row.moduleKey,
            canView: row.canView,
            canAdd: row.canAdd,
            canEdit: row.canEdit,
            canDelete: row.canDelete,
          })),
        )}
      />
      {state?.error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      {readOnly ? (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Admin has full access to every module and cannot be restricted.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group} className="overflow-hidden rounded-xl border border-border">
            <div className="bg-muted/60 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group}
            </div>
            <table className="w-full text-sm">
              <tbody>
                {rows
                  .filter((row) => row.group === group)
                  .map((row) => (
                    <tr key={row.moduleKey} className="border-t border-border">
                      <td className="px-3 py-2">{row.label}</td>
                      {(["canView", "canAdd", "canEdit", "canDelete"] as const).map(
                        (key) => (
                          <td key={key} className="px-2 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={row[key]}
                              disabled={readOnly}
                              onChange={() => toggle(row.moduleKey, key)}
                              className="h-4 w-4"
                              aria-label={`${row.label} ${key}`}
                            />
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        {!readOnly ? (
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            Save permissions
          </Button>
        ) : null}
        <span className={cn("text-xs text-muted-foreground")}>
          View controls whether the module appears in the sidebar.
        </span>
      </div>
    </form>
  );
}
