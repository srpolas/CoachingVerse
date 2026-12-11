import { describe, expect, it, vi } from "vitest";

// The builder is only used on the server; the guard has no meaning in a test.
vi.mock("server-only", () => ({ default: {} }));

import ExcelJS from "exceljs";
import { toXlsx } from "@/lib/table-export-xlsx";

describe("Excel export", () => {
  it("keeps merged header cells and values through a save and load", async () => {
    const sheet = {
      title: "Tabulation Sheet",
      org: { name: "Demo School", lines: ["Dhaka"] },
      meta: [["Class", "Ten"] as [string, string]],
      headers: [
        [{ text: "Roll", rowSpan: 2 }, { text: "Subjects", colSpan: 2 }],
        [{ text: "Bangla" }, { text: "English" }],
      ],
      rows: [
        [1, 80, 70.5],
        [2, null, 60],
      ],
      columnCount: 3,
    };
    const buffer = await toXlsx(sheet);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as never);
    const worksheet = workbook.worksheets[0];

    // Org name, its line, the title and one meta row come before the headers.
    expect(worksheet.getCell("A1").value).toBe("Demo School");
    expect(worksheet.getCell("A3").value).toBe("Tabulation Sheet");
    expect(worksheet.getCell("A4").value).toBe("Class: Ten");
    expect(worksheet.getCell("A5").value).toBe("Roll");
    expect(worksheet.getCell("B6").value).toBe("Bangla");
    expect(worksheet.getCell("C6").value).toBe("English");
    expect(worksheet.getCell("A7").value).toBe(1);
    expect(worksheet.getCell("C7").value).toBe(70.5);
    expect(worksheet.getCell("B8").value).toBeNull();

    // "Roll" spans two header rows and "Subjects" spans two columns.
    expect(worksheet.getCell("A5").master.address).toBe("A5");
    expect(worksheet.getCell("A6").isMerged).toBe(true);
    expect(worksheet.getCell("B5").isMerged).toBe(true);
    expect(worksheet.getCell("C5").isMerged).toBe(true);
  });
});
