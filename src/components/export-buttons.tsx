"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExportFormat, ExportSheet } from "@/lib/table-export";

const LABELS: Record<ExportFormat, string> = {
  xlsx: "Excel",
  csv: "CSV",
  doc: "Word",
};

/**
 * Excel / CSV / Word download buttons for a table. The page builds the grid
 * and the server turns it into the file, so the file matches what is shown.
 */
export function ExportButtons({
  sheet,
  fileName,
  landscape = false,
  formats = ["xlsx", "csv", "doc"],
}: {
  sheet: ExportSheet;
  fileName: string;
  landscape?: boolean;
  formats?: ExportFormat[];
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async (format: ExportFormat) => {
    setBusy(format);
    setError(null);
    try {
      const response = await fetch("/api/tenant/export-table", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format, fileName, landscape, sheet }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        setError(payload?.error ?? "The export failed.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileName}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("The export failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {formats.map((format) => (
        <Button
          key={format}
          type="button"
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() => download(format)}
        >
          {busy === format ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {LABELS[format]}
        </Button>
      ))}
      {error ? <span className="text-xs text-rose-600">{error}</span> : null}
    </div>
  );
}
