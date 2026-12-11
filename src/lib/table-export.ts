/**
 * One table-shaped document that can leave the app as CSV, Excel or Word.
 * The builders here are pure; the Excel builder lives apart because it needs
 * a Node-only library.
 */

export type ExportCell = string | number | null;

export type ExportHeaderCell = {
  text: string;
  colSpan?: number;
  rowSpan?: number;
};

export type ExportSheet = {
  /** Document title, e.g. "Tabulation Sheet". */
  title: string;
  /** Institution heading printed above the title. */
  org?: { name: string; lines?: string[] };
  /** Label/value pairs printed under the title, e.g. Class / Exam. */
  meta?: Array<[string, string]>;
  /** One array per header row; a cell may span columns or rows. */
  headers: ExportHeaderCell[][];
  rows: ExportCell[][];
  /** Grid width, used to pad header rows that rely on spans. */
  columnCount: number;
};

export type ExportFormat = "csv" | "xlsx" | "doc";

export const EXPORT_FORMATS: readonly ExportFormat[] = ["csv", "xlsx", "doc"];

const BOM = "\uFEFF";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Removes characters that are not allowed in file names. */
export function exportFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "export";
}

function cellText(value: ExportCell): string {
  return value == null ? "" : String(value);
}

/**
 * Pads every header row to the grid width so each row is a list of grid
 * positions: a spanning cell is followed by one `null` per covered cell.
 */
export function expandHeaderRow(
  row: ExportHeaderCell[],
  columnCount: number,
): Array<ExportHeaderCell | null> {
  const cells: Array<ExportHeaderCell | null> = [];
  for (const cell of row) {
    cells.push(cell);
    const span = Math.max(1, Math.floor(cell.colSpan ?? 1));
    for (let index = 1; index < span; index += 1) cells.push(null);
  }
  while (cells.length < columnCount) cells.push(null);
  return cells.slice(0, columnCount);
}

/**
 * Places every header cell on the grid, skipping the cells that a spanning
 * cell of an earlier header row still occupies.
 */
export function placeHeaders(
  headers: ExportHeaderCell[][],
  columnCount: number,
): Array<Array<{ column: number; cell: ExportHeaderCell }>> {
  const occupied = headers.map(() => Array<boolean>(columnCount).fill(false));
  return headers.map((row, rowIndex) => {
    const placements: Array<{ column: number; cell: ExportHeaderCell }> = [];
    let column = 0;
    for (const cell of row) {
      const colSpan = Math.max(1, Math.floor(cell.colSpan ?? 1));
      const rowSpan = Math.max(1, Math.floor(cell.rowSpan ?? 1));
      while (column < columnCount && occupied[rowIndex][column]) column += 1;
      if (column >= columnCount) break;
      placements.push({ column, cell });
      for (
        let r = rowIndex;
        r < Math.min(headers.length, rowIndex + rowSpan);
        r += 1
      ) {
        for (let c = column; c < Math.min(columnCount, column + colSpan); c += 1) {
          occupied[r][c] = true;
        }
      }
      column += colSpan;
    }
    return placements;
  });
}

export function toCsv(sheet: ExportSheet): string {
  const csvCell = (value: ExportCell) => {
    const text = cellText(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines: string[] = [];
  if (sheet.org) lines.push(csvCell(sheet.org.name));
  lines.push(csvCell(sheet.title));
  for (const [label, value] of sheet.meta ?? []) {
    lines.push(`${csvCell(label)},${csvCell(value)}`);
  }
  const placed = placeHeaders(sheet.headers, sheet.columnCount);
  sheet.headers.forEach((headerRow, index) => {
    const cells: string[] = Array(sheet.columnCount).fill("");
    for (const { column, cell } of placed[index]) {
      cells[column] = csvCell(cell.text);
    }
    lines.push(cells.join(","));
  });
  for (const row of sheet.rows) lines.push(row.map(csvCell).join(","));
  // The byte order mark lets Excel open UTF-8 names correctly.
  return BOM + lines.join("\r\n");
}

export type WordOptions = {
  landscape?: boolean;
};

export function toWordHtml(sheet: ExportSheet, options: WordOptions = {}): string {
  const page = options.landscape
    ? "size: A4 landscape; margin: 10mm"
    : "size: A4 portrait; margin: 12mm";
  const org = sheet.org
    ? `<div class="org">${escapeHtml(sheet.org.name)}</div>${(sheet.org.lines ?? [])
        .map((line) => `<div class="org-line">${escapeHtml(line)}</div>`)
        .join("")}`
    : "";
  const meta = (sheet.meta ?? [])
    .map(
      ([label, value]) =>
        `<span><b>${escapeHtml(label)}:</b> ${escapeHtml(value)}</span>`,
    )
    .join(" &nbsp; ");
  const headers = sheet.headers
    .map(
      (headerRow) =>
        `<tr>${expandHeaderRow(headerRow, sheet.columnCount)
          .map((cell) =>
            cell
              ? `<th colspan="${Math.max(1, cell.colSpan ?? 1)}" rowspan="${Math.max(1, cell.rowSpan ?? 1)}">${escapeHtml(cell.text)}</th>`
              : "",
          )
          .join("")}</tr>`,
    )
    .join("");
  const body = sheet.rows
    .map(
      (row) =>
        `<tr>${Array.from({ length: sheet.columnCount }, (_, index) => {
          const value = row[index] ?? null;
          const numeric = typeof value === "number";
          return `<td${numeric ? ' class="num"' : ""}>${escapeHtml(cellText(value))}</td>`;
        }).join("")}</tr>`,
    )
    .join("");

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtml(sheet.title)}</title>
<style>
@page { ${page}; }
body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; }
.org { font-size: 15pt; font-weight: bold; text-align: center; }
.org-line { text-align: center; font-size: 9pt; }
.title { font-size: 12pt; font-weight: bold; text-align: center; margin: 8pt 0 4pt; text-transform: uppercase; }
.meta { text-align: center; font-size: 9pt; margin-bottom: 8pt; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 0.5pt solid #444; padding: 2pt 4pt; font-size: 9pt; }
th { background: #e8e8e8; font-weight: bold; text-align: center; }
td.num { text-align: right; mso-number-format: "0.00"; }
</style></head>
<body>${org}<div class="title">${escapeHtml(sheet.title)}</div>${meta ? `<div class="meta">${meta}</div>` : ""}
<table><thead>${headers}</thead><tbody>${body}</tbody></table>
</body></html>`;
}

/** Parses a sheet posted by the browser; returns null when it is not usable. */
export function parseExportSheet(input: unknown): ExportSheet | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const columnCount = Number(raw.columnCount);
  if (!Number.isInteger(columnCount) || columnCount < 1 || columnCount > 200) {
    return null;
  }
  if (!Array.isArray(raw.headers) || !Array.isArray(raw.rows)) return null;
  if (typeof raw.title !== "string" || raw.rows.length > 20000) return null;

  const cell = (value: unknown): ExportCell =>
    typeof value === "number" && Number.isFinite(value)
      ? value
      : value == null
        ? null
        : String(value).slice(0, 2000);
  const headerCell = (value: unknown): ExportHeaderCell => {
    const item = (value ?? {}) as Record<string, unknown>;
    const span = (input: unknown) =>
      Number.isInteger(Number(input)) && Number(input) >= 1 && Number(input) <= 50
        ? Number(input)
        : undefined;
    return {
      text: String(item.text ?? "").slice(0, 500),
      colSpan: span(item.colSpan),
      rowSpan: span(item.rowSpan),
    };
  };
  const org =
    raw.org && typeof raw.org === "object"
      ? (raw.org as Record<string, unknown>)
      : null;

  return {
    title: raw.title.slice(0, 300),
    org: org
      ? {
          name: String(org.name ?? "").slice(0, 300),
          lines: Array.isArray(org.lines)
            ? org.lines.slice(0, 5).map((line) => String(line).slice(0, 300))
            : undefined,
        }
      : undefined,
    meta: Array.isArray(raw.meta)
      ? raw.meta
          .slice(0, 20)
          .filter((pair): pair is [unknown, unknown] => Array.isArray(pair))
          .map((pair) => [String(pair[0]).slice(0, 100), String(pair[1] ?? "").slice(0, 300)])
      : undefined,
    headers: raw.headers.slice(0, 6).map((row) =>
      Array.isArray(row) ? row.slice(0, columnCount).map(headerCell) : [],
    ),
    rows: raw.rows.map((row) =>
      Array.isArray(row) ? row.slice(0, columnCount).map(cell) : [],
    ),
    columnCount,
  };
}
