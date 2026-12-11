"use client";

import { useEffect, useRef, useState } from "react";
import type { Gender, Religion } from "@prisma/client";
import { filterStudents, rollStats, type RosterStudent } from "@/lib/exam-sheets";

/**
 * How many students of the exam the chosen section, gender and religion cover,
 * and which rolls they are — so a room can be given the right range. "Use
 * these rolls" writes that range into the form.
 */
export function RollHint({ roster }: { roster: RosterStudent[] }) {
  const [stats, setStats] = useState(() => rollStats(roster.map((row) => row.roll)));
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = area.current?.closest("form");
    if (!form) return;
    const refresh = () => {
      const chosen = (name: string) =>
        (form.elements.namedItem(name) as HTMLSelectElement | null)?.value || null;
      const matching = filterStudents(roster, {
        houseId: chosen("houseId"),
        gender: chosen("gender") as Gender | null,
        religion: chosen("religion") as Religion | null,
      });
      setStats(rollStats(matching.map((row) => row.roll)));
    };
    form.addEventListener("change", refresh);
    return () => form.removeEventListener("change", refresh);
  }, [roster]);

  const useRolls = () => {
    const form = area.current?.closest("form");
    const input = form?.elements.namedItem("rollRange") as HTMLInputElement | null;
    if (input) input.value = stats.suggestion;
  };

  return (
    <div ref={area} className="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3 text-sm">
      <span className="text-muted-foreground">
        {stats.count} student{stats.count === 1 ? "" : "s"}
        {stats.count > 0 ? ` · rolls ${stats.suggestion || "not assigned"}` : ""}
      </span>
      {stats.suggestion ? (
        <button
          type="button"
          onClick={useRolls}
          className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted-foreground/10"
        >
          Use these rolls
        </button>
      ) : null}
    </div>
  );
}
