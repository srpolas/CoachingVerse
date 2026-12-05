"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { saveSubjectComponents } from "@/server/actions/academic";
import type { FormState } from "@/components/forms/record-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type ComponentRow = {
  key: string;
  label: string;
  total: number;
  pass: number;
  convertTo: number | null;
  convertPass: number | null;
  includeClassTest: boolean;
};

export function ComponentsEditor({
  subjectId,
  initial,
}: {
  subjectId: string;
  initial: ComponentRow[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveSubjectComponents,
    null,
  );
  const [rows, setRows] = useState<ComponentRow[]>(
    initial.length > 0
      ? initial
      : [
          {
            key: "CQ",
            label: "Creative Question",
            total: 70,
            pass: 23,
            convertTo: 70,
            convertPass: 23,
            includeClassTest: true,
          },
        ],
  );

  const update = (index: number, patch: Partial<ComponentRow>) => {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="subjectId" value={subjectId} />
      <input
        type="hidden"
        name="components"
        value={JSON.stringify(
          rows.map((row) => ({
            ...row,
            convertTo:
              row.convertTo == null || Number.isNaN(row.convertTo)
                ? null
                : row.convertTo,
            convertPass:
              row.convertPass == null || Number.isNaN(row.convertPass)
                ? null
                : row.convertPass,
          })),
        )}
      />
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

      <div className="space-y-3">
        {rows.map((row, index) => (
          <div
            key={`${row.key}-${index}`}
            className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground">Code</label>
              <Input
                value={row.key}
                onChange={(e) => update(index, { key: e.target.value })}
                placeholder="CQ"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs text-muted-foreground">Label</label>
              <Input
                value={row.label}
                onChange={(e) => update(index, { label: e.target.value })}
                placeholder="Creative Question"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground">Total</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={row.total}
                onChange={(e) =>
                  update(index, { total: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground">Pass</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={row.pass}
                onChange={(e) =>
                  update(index, { pass: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground">Convert to</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={row.convertTo ?? ""}
                onChange={(e) =>
                  update(index, {
                    convertTo: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                placeholder="Optional"
              />
            </div>
            <div className="flex items-end justify-between gap-2 sm:col-span-1">
              <label className="flex flex-col items-center gap-1 text-[10px] text-muted-foreground">
                CT
                <input
                  type="checkbox"
                  checked={row.includeClassTest}
                  onChange={(e) =>
                    update(index, { includeClassTest: e.target.checked })
                  }
                  className="h-4 w-4"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setRows((current) => current.filter((_, i) => i !== index))
                }
                className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
                title="Remove component"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setRows((current) => [
              ...current,
              {
                key: "",
                label: "",
                total: 0,
                pass: 0,
                convertTo: null,
                convertPass: null,
                includeClassTest: false,
              },
            ])
          }
        >
          <Plus className="h-4 w-4" /> Add component
        </Button>
        <span
          className={cn(
            "text-xs",
            rows.reduce((s, r) => s + r.total, 0) > 0
              ? "text-muted-foreground"
              : "text-destructive",
          )}
        >
          Raw total: {rows.reduce((sum, row) => sum + (row.total || 0), 0)}
        </span>
        <Button type="submit" disabled={pending} className="ml-auto">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save components
        </Button>
      </div>
    </form>
  );
}
