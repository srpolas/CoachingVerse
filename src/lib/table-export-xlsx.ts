import "server-only";
import ExcelJS from "exceljs";
import { expandHeaderRow, type ExportSheet } from "@/lib/table-export";

const THIN = { style: "thin" as const, color: { argb: "FF666666" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

/** Builds an .xlsx workbook for one sheet, with merged header cells kept. */
export async function toXlsx(sheet: ExportSheet): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Report", {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });
  const columns = sheet.columnCount;
  let rowIndex = 1;

  const merged = (text: string, bold = false, size = 11) => {
    const row = worksheet.getRow(rowIndex);
    row.getCell(1).value = text;
    row.getCell(1).font = { bold, size };
    row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    if (columns > 1) worksheet.mergeCells(rowIndex, 1, rowIndex, columns);
    rowIndex += 1;
  };

  if (sheet.org) {
    merged(sheet.org.name, true, 14);
    for (const line of sheet.org.lines ?? []) merged(line, false, 9);
  }
  merged(sheet.title, true, 12);
  for (const [label, value] of sheet.meta ?? []) merged(`${label}: ${value}`, false, 9);

  // Header rows. A cell that spans is followed by covered cells, which are
  // skipped when writing so a merge never overwrites a real value.
  const covered = new Set<string>();
  sheet.headers.forEach((headerRow, headerIndex) => {
    const row = worksheet.getRow(rowIndex + headerIndex);
    expandHeaderRow(headerRow, columns).forEach((cell, columnIndex) => {
      const address = `${rowIndex + headerIndex}:${columnIndex}`;
      if (!cell || covered.has(address)) return;
      const target = row.getCell(columnIndex + 1);
      target.value = cell.text;
      target.font = { bold: true };
      target.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      target.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE8E8E8" },
      };
      const colSpan = Math.max(1, cell.colSpan ?? 1);
      const rowSpan = Math.max(1, cell.rowSpan ?? 1);
      for (let r = 0; r < rowSpan; r += 1) {
        for (let c = 0; c < colSpan; c += 1) {
          covered.add(`${rowIndex + headerIndex + r}:${columnIndex + c}`);
        }
      }
      if (colSpan > 1 || rowSpan > 1) {
        worksheet.mergeCells(
          rowIndex + headerIndex,
          columnIndex + 1,
          rowIndex + headerIndex + rowSpan - 1,
          columnIndex + colSpan,
        );
      }
    });
  });
  const headerEnd = rowIndex + Math.max(sheet.headers.length, 1) - 1;

  const bodyStart = rowIndex + sheet.headers.length;
  sheet.rows.forEach((values, offset) => {
    const row = worksheet.getRow(bodyStart + offset);
    values.forEach((value, columnIndex) => {
      row.getCell(columnIndex + 1).value = value;
    });
  });
  const lastRow = bodyStart + sheet.rows.length - 1;

  for (let r = rowIndex; r <= Math.max(lastRow, headerEnd); r += 1) {
    for (let c = 1; c <= columns; c += 1) {
      worksheet.getRow(r).getCell(c).border = BORDER;
    }
  }

  // Width follows the longest text in the column, within readable bounds.
  for (let c = 1; c <= columns; c += 1) {
    let longest = 6;
    for (let r = rowIndex; r <= lastRow; r += 1) {
      const value = worksheet.getRow(r).getCell(c).value;
      const length = value == null ? 0 : String(value).length;
      if (length > longest) longest = length;
    }
    worksheet.getColumn(c).width = Math.min(longest + 2, 40);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
