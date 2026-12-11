import { describe, expect, it } from "vitest";
import {
  expandHeaderRow,
  exportFileName,
  parseExportSheet,
  toCsv,
  toWordHtml,
} from "@/lib/table-export";
import { resolveRoom, rollInRange } from "@/lib/exam-rooms";

describe("table export", () => {
  const sheet = {
    title: "Tabulation Sheet",
    org: { name: "Demo School", lines: ["Dhaka"] },
    meta: [["Class", "Ten"] as [string, string]],
    headers: [
      [{ text: "Roll", rowSpan: 2 }, { text: "Subjects", colSpan: 2 }],
      [{ text: "Bangla" }, { text: "English" }],
    ],
    rows: [
      [1, 80, 70],
      [2, null, 60],
    ],
    columnCount: 3,
  };

  it("expands spanning header cells to grid positions", () => {
    expect(expandHeaderRow(sheet.headers[0], 3).map((cell) => cell?.text ?? null)).toEqual([
      "Roll",
      "Subjects",
      null,
    ]);
    // Short rows are padded to the grid width.
    expect(expandHeaderRow([{ text: "A" }], 3)).toHaveLength(3);
  });

  it("writes CSV with a byte order mark, flattened headers and quoted cells", () => {
    const csv = toCsv({
      ...sheet,
      rows: [["Hossain, Jr.", 1, null]],
    });
    expect(csv.startsWith("\uFEFFDemo School")).toBe(true);
    expect(csv).toContain("Roll,Subjects,");
    // The second header row starts after the cell spanning both rows.
    expect(csv).toContain(",Bangla,English\r\n");
    expect(csv).toContain('"Hossain, Jr.",1,');
  });

  it("writes a Word-compatible table that keeps spans", () => {
    const html = toWordHtml(sheet, { landscape: true });
    expect(html).toContain("size: A4 landscape");
    expect(html).toContain('<th colspan="2" rowspan="1">Subjects</th>');
    expect(html).toContain('<td class="num">80</td>');
    expect(html).toContain("<td></td>");
  });

  it("rejects unusable payloads and caps what it accepts", () => {
    expect(parseExportSheet(null)).toBeNull();
    expect(parseExportSheet({ title: "x", columnCount: 0, headers: [], rows: [] })).toBeNull();
    expect(parseExportSheet({ title: 1, columnCount: 2, headers: [], rows: [] })).toBeNull();
    const parsed = parseExportSheet({
      title: "T",
      columnCount: 2,
      headers: [[{ text: "A", colSpan: 999 }]],
      rows: [[1, "two", "extra"]],
      meta: [["k", 5]],
    });
    expect(parsed?.headers[0][0].colSpan).toBeUndefined();
    expect(parsed?.rows[0]).toEqual([1, "two"]);
    expect(parsed?.meta).toEqual([["k", "5"]]);
  });

  it("cleans file names", () => {
    expect(exportFileName('Tabulation: Ten / A?')).toBe("Tabulation Ten A");
    expect(exportFileName("   ")).toBe("export");
  });
});

describe("exam room allocation", () => {
  const student = { houseId: "A", gender: "MALE", religion: "ISLAM", roll: 25 };

  it("matches single rolls, ranges, lists and reversed ranges", () => {
    expect(rollInRange(25, "25")).toBe(true);
    expect(rollInRange(25, "20-30")).toBe(true);
    expect(rollInRange(25, "30-20")).toBe(true);
    expect(rollInRange(25, "1-5, 25")).toBe(true);
    expect(rollInRange(25, "1-5")).toBe(false);
    expect(rollInRange(25, "abc")).toBe(false);
    expect(rollInRange(25, null)).toBe(false);
  });

  it("applies only allocations whose limits are empty or match", () => {
    expect(resolveRoom([{ houseId: "B", gender: null, religion: null, rollRange: "1-50", roomNo: "101" }], student)).toBeNull();
    expect(resolveRoom([{ houseId: null, gender: "FEMALE", religion: null, rollRange: "1-50", roomNo: "101" }], student)).toBeNull();
    expect(
      resolveRoom([{ houseId: "A", gender: null, religion: "ISLAM", rollRange: "20-30", roomNo: "202" }], student),
    ).toBe("202");
  });

  it("prefers the most specific allocation", () => {
    const room = resolveRoom(
      [
        { houseId: "A", gender: null, religion: null, rollRange: "1-50", roomNo: "101" },
        { houseId: null, gender: null, religion: "ISLAM", rollRange: "1-50", roomNo: "102" },
        { houseId: null, gender: "MALE", religion: null, rollRange: "1-50", roomNo: "103" },
      ],
      student,
    );
    expect(room).toBe("103");
  });
});
