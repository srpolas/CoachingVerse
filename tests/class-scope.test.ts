import { describe, expect, it } from "vitest";
import { isClassAllowed, parseClassScope } from "@/lib/class-scope-rules";

describe("parseClassScope", () => {
  it("treats missing, empty and malformed values as every class", () => {
    expect(parseClassScope(null)).toBeNull();
    expect(parseClassScope(undefined)).toBeNull();
    expect(parseClassScope([])).toBeNull();
    expect(parseClassScope("class-1")).toBeNull();
    expect(parseClassScope({ classId: "class-1" })).toBeNull();
    expect(parseClassScope(["", 42, null])).toBeNull();
  });

  it("keeps distinct non-empty class ids", () => {
    expect(parseClassScope(["class-1", "class-2", "class-1", "", 3])).toEqual([
      "class-1",
      "class-2",
    ]);
  });
});

describe("isClassAllowed", () => {
  it("allows every class without a scope", () => {
    expect(isClassAllowed(null, "class-1")).toBe(true);
    expect(isClassAllowed(null, null)).toBe(true);
  });

  it("checks membership when a scope is set", () => {
    const scope = ["class-1", "class-2"];
    expect(isClassAllowed(scope, "class-1")).toBe(true);
    expect(isClassAllowed(scope, "class-3")).toBe(false);
    expect(isClassAllowed(scope, null)).toBe(false);
    expect(isClassAllowed(scope, undefined)).toBe(false);
  });
});
