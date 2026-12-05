import { describe, expect, it } from "vitest";
import {
  classTypeLabel,
  defaultComponentRows,
  groupLabel,
  parseComponentRows,
  parseIdList,
  subjectGroups,
} from "@/lib/academic";

describe("parseComponentRows", () => {
  it("accepts a valid list and normalises codes and numbers", () => {
    const parsed = parseComponentRows(
      JSON.stringify([
        {
          key: " mcq ",
          label: " Multiple Choice ",
          total: "30",
          pass: 10,
          convertTo: 30,
          convertPass: null,
          includeClassTest: true,
        },
      ]),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rows).toEqual([
      {
        key: "MCQ",
        label: "Multiple Choice",
        total: 30,
        pass: 10,
        convertTo: 30,
        convertPass: null,
        includeClassTest: true,
        active: true,
      },
    ]);
  });

  it("rejects an empty list, duplicate codes and invalid totals", () => {
    expect(parseComponentRows([])).toMatchObject({ ok: false });
    expect(
      parseComponentRows([
        { key: "CQ", label: "a", total: 10, pass: 0 },
        { key: "cq", label: "b", total: 10, pass: 0 },
      ]),
    ).toMatchObject({ ok: false, error: 'Component code "CQ" is used more than once.' });
    expect(
      parseComponentRows([{ key: "CQ", label: "a", total: 0, pass: 0 }]),
    ).toMatchObject({ ok: false, error: "Component totals must be greater than zero." });
    expect(
      parseComponentRows([{ key: "CQ", label: "a", total: 10, pass: -1 }]),
    ).toMatchObject({ ok: false });
  });

  it("rejects malformed input", () => {
    expect(parseComponentRows("{not json")).toMatchObject({ ok: false });
    expect(parseComponentRows({ key: "CQ" })).toMatchObject({ ok: false });
    expect(
      parseComponentRows([{ key: "", label: "a", total: 10, pass: 0 }]),
    ).toMatchObject({ ok: false, error: "Each component needs a code and a label." });
  });
});

describe("subjectGroups", () => {
  it("treats a common subject as applying to every group", () => {
    expect(subjectGroups({ groups: [], group: "COMMON" })).toEqual(["COMMON"]);
    expect(subjectGroups({ groups: ["COMMON", "SCIENCE"], group: "SCIENCE" })).toEqual([
      "COMMON",
    ]);
  });

  it("returns every extra group and falls back to the single column", () => {
    expect(
      subjectGroups({ groups: ["HUMANITIES", "SCIENCE"], group: "SCIENCE" }),
    ).toEqual(["HUMANITIES", "SCIENCE"]);
    expect(subjectGroups({ groups: [], group: "BUSINESS_STUDIES" })).toEqual([
      "BUSINESS_STUDIES",
    ]);
  });
});

describe("parseIdList", () => {
  it("reads a JSON array and removes duplicates", () => {
    expect(parseIdList('["a", "b", "a"]')).toEqual(["a", "b"]);
  });

  it("returns an empty list for blank, malformed or missing input", () => {
    expect(parseIdList("")).toEqual([]);
    expect(parseIdList("nope")).toEqual([]);
    expect(parseIdList(null)).toEqual([]);
  });
});

describe("labels and defaults", () => {
  it("formats every group and class type", () => {
    expect(groupLabel("BUSINESS_STUDIES")).toBe("Business studies");
    expect(groupLabel("HUMANITIES")).toBe("Humanities");
    expect(classTypeLabel("NOT_ASSIGN")).toBe("Not assigned");
    expect(classTypeLabel("INDIVIDUAL")).toBe("Individual");
    expect(classTypeLabel("COMMON")).toBe("Common");
  });

  it("ships CQ and MCQ as the default components", () => {
    const rows = defaultComponentRows();
    expect(rows.map((row) => row.key)).toEqual(["CQ", "MCQ"]);
    expect(rows[0].includeClassTest).toBe(true);
    expect(rows[1].active).toBe(true);
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(100);
  });
});
