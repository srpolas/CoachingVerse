"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { saveExamSubjectSettings } from "@/server/actions/exams";
import type { FormState } from "@/server/actions/tenant-shared";

export type EditorComponent = {
  id: string;
  componentKey: string;
  label: string;
  totalMark: string;
  passMark: string;
  convertTo: string | null;
  convertPass: string | null;
  includeClassTest: boolean;
};

export type AddableComponent = {
  componentKey: string;
  label: string;
  totalMark: string;
  passMark: string;
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Converted mark of a component, falling back to its raw total. */
function converted(value: string | null, fallback: string): number {
  const raw = value == null || value === "" ? Number(fallback) : Number(value);
  return Number.isFinite(raw) ? raw : 0;
}

/**
 * Inline editor for one exam subject: full mark, pass rules and the component
 * (mark distribution) rows. Saving re-grades the marks already entered.
 */
export function ExamSubjectEditor({
  examSubject,
}: {
  examSubject: {
    id: string;
    name: string;
    fullMark: string;
    overallPassMark: string;
    passingType: "OVERALL" | "INDIVIDUAL";
    components: EditorComponent[];
    /** Components the subject defines that this exam left out. */
    addable: AddableComponent[];
  };
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveExamSubjectSettings,
    null,
  );
  const [rows, setRows] = useState(examSubject.components);
  const [removed, setRemoved] = useState<string[]>([]);
  const [addComponent, setAddComponent] = useState("");
  const [fullMark, setFullMark] = useState(examSubject.fullMark);
  const [passMark, setPassMark] = useState(examSubject.overallPassMark);

  const visible = rows.filter(
    (row) => !removed.includes(row.componentKey),
  );
  const sums = useMemo(
    () =>
      visible.reduce(
        (total, row) => ({
          full: total.full + converted(row.convertTo, row.totalMark),
          pass: total.pass + converted(row.convertPass, row.passMark),
        }),
        { full: 0, pass: 0 },
      ),
    [visible],
  );

  const update = (key: string, patch: Partial<EditorComponent>) =>
    setRows((current) =>
      current.map((row) =>
        row.componentKey === key ? { ...row, ...patch } : row,
      ),
    );

  return (
    <details className="group rounded-xl border border-border bg-muted/20 p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Pencil className="h-4 w-4" /> Edit {examSubject.name}
      </summary>

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="id" value={examSubject.id} />
        <input type="hidden" name="addComponent" value={addComponent} />
        {removed.map((key) => (
          <input key={key} type="hidden" name="remove" value={key} />
        ))}
        {state?.error ? (
          <p className="flex items-center gap-2 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4" /> {state.error}
          </p>
        ) : null}
        {state?.success ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {state.success}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-medium">
            <span>Full mark</span>
            <Input
              name="fullMark"
              type="number"
              min={1}
              step="0.01"
              value={fullMark}
              onChange={(event) => setFullMark(event.target.value)}
              required
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            <span>Overall pass mark</span>
            <Input
              name="overallPassMark"
              type="number"
              min={0}
              step="0.01"
              value={passMark}
              onChange={(event) => setPassMark(event.target.value)}
              required
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            <span>Passing type</span>
            <Select name="passingType" defaultValue={examSubject.passingType}>
              <option value="OVERALL">Overall total</option>
              <option value="INDIVIDUAL">Each component</option>
            </Select>
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Mark distribution
            </p>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              Components add up to {round2(sums.full)} marks, pass at{" "}
              {round2(sums.pass)}.
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setFullMark(String(round2(sums.full)));
                  setPassMark(String(round2(sums.pass)));
                }}
              >
                Use these sums
              </Button>
            </p>
          </div>

          {visible.length === 0 ? (
            <p className="text-xs text-rose-700">
              Keep at least one component, or add one below.
            </p>
          ) : (
            visible.map((component) => (
              <div
                key={component.componentKey}
                className="grid gap-2 rounded-lg border border-border bg-background p-2 sm:grid-cols-[1fr_70px_70px_90px_90px_auto_auto]"
              >
                <label className="space-y-1 text-xs">
                  <span className="font-medium">{component.componentKey}</span>
                  <Input
                    name={`component.${component.componentKey}.label`}
                    value={component.label}
                    onChange={(event) =>
                      update(component.componentKey, { label: event.target.value })
                    }
                  />
                </label>
                {(
                  [
                    ["totalMark", "Total", component.totalMark],
                    ["passMark", "Pass", component.passMark],
                    ["convertTo", "Converts to", component.convertTo ?? ""],
                    ["convertPass", "Pass after", component.convertPass ?? ""],
                  ] as Array<[keyof EditorComponent, string, string]>
                ).map(([field, caption, value]) => (
                  <label key={field} className="space-y-1 text-xs">
                    <span className="font-medium">{caption}</span>
                    <Input
                      name={`component.${component.componentKey}.${field}`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={value}
                      onChange={(event) =>
                        update(component.componentKey, {
                          [field]: event.target.value,
                        } as Partial<EditorComponent>)
                      }
                      required={field === "totalMark" || field === "passMark"}
                    />
                  </label>
                ))}
                <label className="flex items-end gap-2 pb-2 text-xs">
                  <input
                    type="checkbox"
                    name={`component.${component.componentKey}.includeClassTest`}
                    checked={component.includeClassTest}
                    onChange={(event) =>
                      update(component.componentKey, {
                        includeClassTest: event.target.checked,
                      })
                    }
                    className="h-4 w-4"
                  />
                  Class test feeds it
                </label>
                <div className="flex items-end pb-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    title="Leave this component out of the exam"
                    onClick={() =>
                      setRemoved((current) => [...current, component.componentKey])
                    }
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}

          {examSubject.addable.length > 0 ? (
            <label className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium">Add a component</span>
              <Select
                className="w-56"
                value={addComponent}
                onChange={(event) => setAddComponent(event.target.value)}
              >
                <option value="">None</option>
                {examSubject.addable.map((component) => (
                  <option key={component.componentKey} value={component.componentKey}>
                    {component.label} ({component.componentKey}, out of{" "}
                    {component.totalMark})
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
        </div>

        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save and re-grade
        </Button>
      </form>
    </details>
  );
}
