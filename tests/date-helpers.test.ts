import { describe, expect, it } from "vitest";
import {
  addDays,
  calendarDate,
  formatDate,
  isCalendarDate,
  parseCalendarDate,
  toDateInputValue,
} from "@/lib/utils";

// A calendar date is stored at midnight UTC and must print as that day
// whatever time zone the server keeps.
describe("calendar dates", () => {
  it("parses a typed day to midnight UTC and rejects other text", () => {
    expect(parseCalendarDate("2026-12-20")?.toISOString()).toBe(
      "2026-12-20T00:00:00.000Z",
    );
    expect(parseCalendarDate("20/12/2026")).toBeNull();
    expect(parseCalendarDate("2026-13-01")).toBeNull();
    expect(parseCalendarDate("")).toBeNull();
  });

  it("prints a stored calendar date as that day", () => {
    const stored = new Date("2026-12-20T00:00:00.000Z");
    expect(isCalendarDate(stored)).toBe(true);
    expect(formatDate(stored)).toBe("20 Dec 2026");
    expect(toDateInputValue(stored)).toBe("2026-12-20");
  });

  it("reads any other instant on the server's own day", () => {
    const morning = new Date(2026, 11, 20, 9, 30);
    expect(isCalendarDate(morning)).toBe(false);
    expect(formatDate(morning)).toBe("20 Dec 2026");
    expect(toDateInputValue(morning)).toBe("2026-12-20");
  });

  it("takes today from the server clock, late in the evening too", () => {
    const lateEvening = new Date(2026, 11, 20, 23, 59);
    expect(calendarDate(lateEvening).toISOString()).toBe(
      "2026-12-20T00:00:00.000Z",
    );
    expect(addDays(calendarDate(lateEvening), 1).toISOString()).toBe(
      "2026-12-21T00:00:00.000Z",
    );
  });
});
