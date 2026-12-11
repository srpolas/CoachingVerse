"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

export type ConnectableExam = { id: string; label: string; className: string };

/** Weight in percent; empty until the exam is ticked. */
export type ConnectedExamInitial = { examId: string; weight: number };

/**
 * Picks the exams a combined (year final) result adds up and their weights.
 * Posts each chosen exam as `connected` = "examId:weight".
 */
export function ConnectedExamsEditor({
  exams,
  initial = [],
}: {
  exams: ConnectableExam[];
  initial?: ConnectedExamInitial[];
}) {
  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.map((item) => [item.examId, String(item.weight)])),
  );
  const [query, setQuery] = useState("");

  const chosen = exams.filter((exam) => weights[exam.id] !== undefined);
  const visible = exams.filter((exam) =>
    `${exam.className} ${exam.label}`.toLowerCase().includes(query.toLowerCase()),
  );
  const remaining = exams.length - chosen.length;
  const total = chosen.reduce(
    (sum, exam) => sum + (Number(weights[exam.id]) || 0),
    0,
  );
  const restIsOwn = chosen.length === 1;

  return (
    <fieldset className="rounded-xl border border-border bg-muted/20 p-4">
      <legend className="px-1 text-sm font-medium">Exams this result adds up</legend>
      <p className="mb-3 text-xs text-muted-foreground">
        Tick the exams and give each a share of 100. With two or more exams the
        shares must add up to 100. With one exam, its share is taken from that
        exam and the rest from marks entered here.
      </p>
      {remaining === 0 ? (
        <p className="text-xs text-muted-foreground">
          No other exam of this class can be added.
        </p>
      ) : (
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find an exam…"
          aria-label="Find an exam"
          className="mb-2 h-8 w-56 rounded-md border border-input bg-background px-2 text-xs"
        />
      )}
      <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
        {visible.map((exam) => {
          const checked = weights[exam.id] !== undefined;
          return (
            <li
              key={exam.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) =>
                    setWeights((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[exam.id] = "";
                      else delete next[exam.id];
                      return next;
                    })
                  }
                  className="h-4 w-4"
                />
                <span className="truncate">
                  <span className="font-medium">{exam.label}</span>
                  <span className="text-xs text-muted-foreground"> · {exam.className}</span>
                </span>
              </label>
              {checked ? (
                <label className="flex items-center gap-1 text-xs text-muted-foreground">
                  share
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    step="0.01"
                    value={weights[exam.id]}
                    onChange={(event) =>
                      setWeights((current) => ({ ...current, [exam.id]: event.target.value }))
                    }
                    className="h-8 w-20"
                  />
                  %
                </label>
              ) : null}
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 ? (
        <p className="mt-2 text-xs">
          Shares add up to {total}%.{" "}
          {chosen.length >= 2 && total !== 100 ? (
            <span className="text-rose-700">
              Two or more exams must add up to 100%.
            </span>
          ) : restIsOwn ? (
            <span className="text-muted-foreground">
              The remaining {100 - total}% comes from marks entered here.
            </span>
          ) : (
            <span className="text-emerald-700">Ready.</span>
          )}
        </p>
      ) : null}
      {chosen.map((exam) => (
        <input
          key={exam.id}
          type="hidden"
          name="connected"
          value={`${exam.id}:${weights[exam.id]}`}
        />
      ))}
    </fieldset>
  );
}
