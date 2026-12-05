"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  emptyComponentRow,
  type ComponentRow,
  type RecordedMarks,
} from "@/lib/academic";

export type { RecordedMarks };

function Cell({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/**
 * Controlled editor for a subject's assessment components. The inputs carry
 * no name on purpose: the owning form posts the rows as one JSON field.
 */
export function ComponentRows({
  rows,
  onChange,
  recorded,
}: {
  rows: ComponentRow[];
  onChange: (rows: ComponentRow[]) => void;
  recorded?: RecordedMarks;
}) {
  const update = (index: number, patch: Partial<ComponentRow>) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const move = (index: number, step: -1 | 1) => {
    const target = index + step;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {rows.map((row, index) => {
        const marks = recorded?.[row.key];
        return (
          <div
            key={index}
            className="rounded-xl border border-border p-3"
          >
            <div className="grid gap-3 sm:grid-cols-12">
              <Cell label="Code" className="sm:col-span-2">
                <Input
                  value={row.key}
                  onChange={(e) => update(index, { key: e.target.value })}
                  placeholder="CQ"
                  aria-label="Component code"
                />
              </Cell>
              <Cell label="Label" className="sm:col-span-4">
                <Input
                  value={row.label}
                  onChange={(e) => update(index, { label: e.target.value })}
                  placeholder="Creative Question"
                  aria-label="Component label"
                />
              </Cell>
              <Cell label="Total" className="sm:col-span-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={row.total}
                  onChange={(e) =>
                    update(index, { total: Number(e.target.value) || 0 })
                  }
                  aria-label="Total marks"
                />
              </Cell>
              <Cell label="Pass" className="sm:col-span-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={row.pass}
                  onChange={(e) =>
                    update(index, { pass: Number(e.target.value) || 0 })
                  }
                  aria-label="Pass mark"
                />
              </Cell>
              <Cell label="Convert to" className="sm:col-span-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={row.convertTo ?? ""}
                  onChange={(e) =>
                    update(index, {
                      convertTo:
                        e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                  placeholder="Optional"
                  aria-label="Converted total"
                />
              </Cell>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={row.includeClassTest}
                  onChange={(e) =>
                    update(index, { includeClassTest: e.target.checked })
                  }
                  className="h-4 w-4"
                />
                Include class test
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={row.active}
                  onChange={(e) => update(index, { active: e.target.checked })}
                  className="h-4 w-4"
                />
                Active
              </label>

              {marks ? (
                <Badge
                  tone={marks.students > 0 ? "warning" : "neutral"}
                  title={`${marks.entries} recorded marks across exams`}
                >
                  {marks.students} student{marks.students === 1 ? "" : "s"} ·{" "}
                  {marks.entries} mark{marks.entries === 1 ? "" : "s"}
                </Badge>
              ) : null}

              <span className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40"
                  title="Move up"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === rows.length - 1}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40"
                  title="Move down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange(rows.filter((_, i) => i !== index))
                  }
                  className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
                  title="Remove component"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </span>
            </div>

            {marks && marks.students > 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Marks already recorded stay on past exams. To pause this
                component for new exams, untick Active instead of removing it.
              </p>
            ) : null}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onChange([...rows, emptyComponentRow()])}
          className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          Add component
        </button>
        <span className="text-xs text-muted-foreground">
          Raw total: {rows.reduce((sum, row) => sum + (row.total || 0), 0)}
        </span>
      </div>
    </div>
  );
}
