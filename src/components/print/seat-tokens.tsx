"use client";

import { useState, type CSSProperties } from "react";
import { pagesOf } from "@/lib/exam-sheets";
import { PageSetup } from "@/components/print/page-setup";

export type SeatToken = {
  key: string;
  org: string;
  exam: string;
  className: string;
  section: string;
  roll: number;
  room: string;
  name: string;
  code: string;
};

// Full paper heights; the printed page itself loses the top and bottom margin.
const PAPER_HEIGHTS = { A4: "297mm", Letter: "279.4mm" } as const;

const SHOWS: Array<{ key: string; label: string }> = [
  { key: "exam", label: "Institution and exam" },
  { key: "class", label: "Class" },
  { key: "section", label: "Section" },
  { key: "name", label: "Student name" },
  { key: "id", label: "Student ID" },
  { key: "room", label: "Room" },
];

/**
 * Seat tokens laid out several to a page — three across and five down on an
 * A4 page by default. The controls above the grid change the grid, the gaps
 * and what each token shows, and print the same way.
 */
export function SeatTokenGrid({ tokens }: { tokens: SeatToken[] }) {
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(5);
  const [gap, setGap] = useState(1);
  const [paper, setPaper] = useState<"A4" | "Letter">("A4");
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const clamp = (value: number, low: number, high: number) =>
    Math.min(high, Math.max(low, Math.floor(value) || low));
  const columns = clamp(cols, 1, 6);
  const lines = clamp(rows, 1, 10);
  const pages = pagesOf(tokens, columns * lines);

  const style = {
    "--token-cols": columns,
    "--token-rows": lines,
    "--token-gap": `${clamp(gap, 0, 10)}mm`,
    "--token-page-height": PAPER_HEIGHTS[paper],
  } as CSSProperties;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Tokens per row
          <input
            type="number"
            min={1}
            max={6}
            value={cols}
            onChange={(event) => setCols(Number(event.target.value))}
            className="block h-9 w-20 rounded-md border border-input bg-background px-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Rows per page
          <input
            type="number"
            min={1}
            max={10}
            value={rows}
            onChange={(event) => setRows(Number(event.target.value))}
            className="block h-9 w-20 rounded-md border border-input bg-background px-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Gap (mm)
          <input
            type="number"
            min={0}
            max={10}
            value={gap}
            onChange={(event) => setGap(Number(event.target.value))}
            className="block h-9 w-20 rounded-md border border-input bg-background px-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Paper
          <select
            value={paper}
            onChange={(event) => setPaper(event.target.value as "A4" | "Letter")}
            className="block h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="A4">A4</option>
            <option value="Letter">Letter</option>
          </select>
        </label>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {SHOWS.map((item) => (
            <label key={item.key} className="flex items-center gap-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={!hidden[item.key]}
                onChange={(event) =>
                  setHidden((current) => ({ ...current, [item.key]: !event.target.checked }))
                }
                className="h-4 w-4"
              />
              {item.label}
            </label>
          ))}
        </div>
      </div>

      <PageSetup size={`${paper === "A4" ? "A4" : "letter"} portrait`} margin="5mm" />

      <div
        id="token-grid"
        className="token-grid mx-auto max-w-[210mm] p-[5mm] print:p-0"
        style={style}
        data-hide-exam={hidden.exam ?? false}
        data-hide-class={hidden.class ?? false}
        data-hide-section={hidden.section ?? false}
        data-hide-name={hidden.name ?? false}
        data-hide-id={hidden.id ?? false}
        data-hide-room={hidden.room ?? false}
      >
        {pages.map((page, pageIndex) => (
          <div key={pageIndex} className="token-page">
            {page.map((token) => (
              <div key={token.key} className="token-cell">
                <div className="seat-token text-[11px] leading-tight">
                  <p className="token-exam border-b border-slate-200 pb-0.5 text-[10px] font-bold">
                    {token.org}
                    <span className="block font-normal">{token.exam}</span>
                  </p>
                  <p className="token-class mt-1 text-xs font-bold text-emerald-700">
                    {token.className}
                  </p>
                  <p className="token-section text-xs font-bold">
                    Section: {token.section}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-600">SEAT NO / ROLL</p>
                  <p className="my-0.5 text-4xl font-black leading-none">{token.roll}</p>
                  <p className="token-room mx-auto rounded bg-slate-800 px-2 py-0.5 text-xs font-bold text-white">
                    ROOM: {token.room}
                  </p>
                  <p className="token-name mt-1 border-t border-slate-200 pt-0.5 text-xs font-bold">
                    {token.name}
                  </p>
                  <p className="token-id text-[10px]">ID: {token.code}</p>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
