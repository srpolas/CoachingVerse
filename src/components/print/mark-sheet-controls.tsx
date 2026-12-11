"use client";

import { useEffect, useState } from "react";

const CONTROLS: Array<{
  label: string;
  variable: string;
  initial: number;
  low: number;
  high: number;
}> = [
  { label: "Font size (px)", variable: "--sheet-font", initial: 12, low: 8, high: 18 },
  { label: "Mark box width (px)", variable: "--sheet-col-width", initial: 38, low: 24, high: 80 },
  { label: "Name width (px)", variable: "--sheet-name-width", initial: 150, low: 90, high: 260 },
];

/**
 * Resizes the mark input sheet before printing: the type, the boxes for marks
 * and the column for names. Values are kept within a range that still fits
 * the page.
 */
export function MarkSheetControls() {
  const [values, setValues] = useState<Record<string, string>>(
    () => Object.fromEntries(CONTROLS.map((control) => [control.variable, String(control.initial)])),
  );

  // The sizes belong to this page only.
  useEffect(
    () => () => {
      for (const control of CONTROLS) {
        document.documentElement.style.removeProperty(control.variable);
      }
    },
    [],
  );

  const change = (control: (typeof CONTROLS)[number], raw: string) => {
    setValues((current) => ({ ...current, [control.variable]: raw }));
    const number = Number(raw);
    if (raw !== "" && Number.isFinite(number)) {
      const size = Math.min(control.high, Math.max(control.low, Math.floor(number)));
      document.documentElement.style.setProperty(control.variable, `${size}px`);
    }
  };

  return (
    <div className="no-print flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
      {CONTROLS.map((control) => (
        <label
          key={control.variable}
          className="space-y-1 text-xs font-medium text-muted-foreground"
        >
          {control.label}
          <input
            type="number"
            min={control.low}
            max={control.high}
            value={values[control.variable] ?? control.initial}
            onChange={(event) => change(control, event.target.value)}
            className="block h-9 w-28 rounded-md border border-input bg-background px-2 text-sm"
          />
        </label>
      ))}
    </div>
  );
}
