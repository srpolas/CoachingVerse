import { describe, expect, it } from "vitest";
import { normalizeRollRange } from "@/lib/exam-rooms";
import {
  admitSchedule,
  componentLabel,
  dateStamp,
  dayName,
  filterStudents,
  formatClock,
  pagesOf,
  routineFor,
  roomAllocations,
  rollStats,
  sheetSubjects,
  shortDate,
  studentRoom,
  takesSubject,
  timeRange,
  type SheetRoutine,
  type SheetStudent,
  type SheetSubject,
} from "@/lib/exam-sheets";

function student(overrides: Partial<SheetStudent> & { id: string }): SheetStudent {
  return {
    code: `S${overrides.id}`,
    name: `Student ${overrides.id}`,
    roll: 1,
    houseId: "A",
    houseName: "Section A",
    group: "SCIENCE",
    gender: "MALE",
    religion: "ISLAM",
    photoUrl: null,
    subjects: [],
    ...overrides,
  };
}

function routine(overrides: Partial<SheetRoutine> & { id: string }): SheetRoutine {
  return {
    subjectId: null,
    houseId: null,
    examDate: null,
    startTime: null,
    endTime: null,
    roomNo: null,
    gender: null,
    religion: null,
    rollRange: null,
    ...overrides,
  };
}

const day = (date: string) => new Date(`${date}T00:00:00.000Z`);

describe("filtering the roster", () => {
  const roster = [
    student({ id: "a", roll: 1, houseId: "A", group: "SCIENCE", gender: "MALE", religion: "ISLAM" }),
    student({ id: "b", roll: 2, houseId: "B", group: "HUMANITIES", gender: "FEMALE", religion: "HINDUISM" }),
    student({ id: "c", roll: 3, houseId: "A", group: "SCIENCE", gender: "FEMALE", religion: null }),
    student({ id: "d", roll: 40, houseId: "A", group: "SCIENCE", gender: null, religion: "ISLAM" }),
  ];

  it("narrows by section, group, gender and religion", () => {
    expect(filterStudents(roster, { houseId: "A" }).map((row) => row.id)).toEqual(["a", "c", "d"]);
    expect(filterStudents(roster, { group: "HUMANITIES" }).map((row) => row.id)).toEqual(["b"]);
    expect(filterStudents(roster, { gender: "FEMALE" }).map((row) => row.id)).toEqual(["b", "c"]);
    expect(filterStudents(roster, { religion: "ISLAM" }).map((row) => row.id)).toEqual(["a", "d"]);
  });

  it("keeps a roll range with both ends included", () => {
    expect(filterStudents(roster, { startRoll: 2, endRoll: 3 }).map((row) => row.id)).toEqual(["b", "c"]);
    expect(filterStudents(roster, { endRoll: 3 }).map((row) => row.id)).toEqual(["a", "b", "c"]);
    expect(filterStudents(roster, { startRoll: 3 }).map((row) => row.id)).toEqual(["c", "d"]);
  });

  it("lists everyone without filters", () => {
    expect(filterStudents(roster, {})).toHaveLength(4);
  });
});

describe("subject columns", () => {
  const subjects: SheetSubject[] = [
    { subjectId: "math", name: "Math", code: "1", components: ["CQ", "MCQ"] },
    { subjectId: "bangla", name: "Bangla", code: "2", components: ["CQ"] },
    { subjectId: "ict", name: "ICT", code: "3", components: [] },
  ];
  const routines = [
    routine({ id: "r1", subjectId: "math", examDate: day("2026-12-20") }),
    routine({ id: "r2", subjectId: "bangla", examDate: day("2026-12-18") }),
  ];

  it("sits a listed subject, or every subject without a list of its own", () => {
    const own = student({ id: "a", subjects: [{ subjectId: "math", type: "MAJOR" }] });
    expect(takesSubject(own, "math")).toBe(true);
    expect(takesSubject(own, "ict")).toBe(false);
    expect(takesSubject(student({ id: "b" }), "ict")).toBe(true);
  });

  it("keeps the subjects the listed students take, in exam date order", () => {
    const listed = [student({ id: "a", subjects: [{ subjectId: "ict", type: "FOURTH" }] }), student({ id: "b" })];
    expect(sheetSubjects(subjects, routines, listed).map((row) => row.name)).toEqual([
      "Bangla",
      "Math",
      "ICT",
    ]);
  });

  it("leaves out a subject nobody on the sheet takes", () => {
    const listed = [student({ id: "a", subjects: [{ subjectId: "math", type: "MAJOR" }] })];
    expect(sheetSubjects(subjects, routines, listed).map((row) => row.name)).toEqual(["Math"]);
  });
});

describe("routines and rooms", () => {
  const routines = [
    routine({ id: "g", subjectId: "math", examDate: day("2026-12-20"), roomNo: "101" }),
    routine({ id: "s", subjectId: "math", houseId: "A", examDate: day("2026-12-21"), roomNo: "201" }),
    routine({ id: "room1", rollRange: "1-30", roomNo: "101", houseId: "A" }),
    routine({ id: "room2", rollRange: "1-30", roomNo: "Girls hall", gender: "FEMALE" }),
    routine({ id: "ignored", rollRange: "5", roomNo: null }),
  ];

  it("uses the section's own date when there is one", () => {
    expect(routineFor(routines, "math", "A")?.id).toBe("s");
    expect(routineFor(routines, "math", "B")?.id).toBe("g");
    expect(routineFor(routines, "bangla", "A")).toBeNull();
  });

  it("treats rows with a roll range and a room as allocations", () => {
    expect(roomAllocations(routines).map((row) => row.roomNo)).toEqual(["101", "Girls hall"]);
  });

  it("gives a student their most specific room", () => {
    const boy = student({ id: "a", roll: 7, houseId: "A", gender: "MALE" });
    const girl = student({ id: "b", roll: 7, houseId: "A", gender: "FEMALE" });
    const outside = student({ id: "c", roll: 77, houseId: "A", gender: "MALE" });
    expect(studentRoom(routines, boy)).toBe("101");
    expect(studentRoom(routines, girl)).toBe("Girls hall");
    expect(studentRoom(routines, outside)).toBe("N/A");
  });
});

describe("admit card schedule", () => {
  const subjects: SheetSubject[] = [
    { subjectId: "math", name: "Math", code: "101", components: [] },
    { subjectId: "ict", name: "ICT", code: "103", components: [] },
    { subjectId: "bangla", name: "Bangla", code: "102", components: [] },
  ];
  const routines = [
    routine({ id: "m", subjectId: "math", examDate: day("2026-12-20"), startTime: "10:00", endTime: "13:00" }),
    routine({ id: "i", subjectId: "ict", examDate: day("2026-12-18"), startTime: "14:00" }),
    // Bangla has no date yet, so it is left out.
  ];

  it("lists the student's dated subjects in date order and marks the fourth one", () => {
    const row = student({
      id: "a",
      subjects: [
        { subjectId: "math", type: "MAJOR" },
        { subjectId: "ict", type: "FOURTH" },
      ],
    });
    expect(admitSchedule(subjects, routines, row)).toEqual([
      expect.objectContaining({ name: "ICT", code: "103", fourth: true, startTime: "14:00" }),
      expect.objectContaining({ name: "Math", code: "101", fourth: false, endTime: "13:00" }),
    ]);
  });

  it("is empty while no date is set", () => {
    expect(admitSchedule(subjects, [], student({ id: "a" }))).toEqual([]);
  });
});

describe("sheet layout and printing helpers", () => {
  it("splits students into pages of a fixed size", () => {
    expect(pagesOf([1, 2, 3, 4, 5, 6, 7], 4)).toEqual([[1, 2, 3, 4], [5, 6, 7]]);
    expect(pagesOf([], 4)).toEqual([]);
    expect(pagesOf([1, 2], 0)).toEqual([[1], [2]]);
  });

  it("sums up rolls for a room", () => {
    expect(rollStats([12, 5, 40])).toEqual({ count: 3, minRoll: 5, maxRoll: 40, suggestion: "5-40" });
    expect(rollStats([8])).toEqual({ count: 1, minRoll: 8, maxRoll: 8, suggestion: "8" });
    expect(rollStats([])).toEqual({ count: 0, minRoll: 0, maxRoll: 0, suggestion: "" });
    // A student left without a roll is counted but does not widen the range.
    expect(rollStats([0, 3, 2])).toEqual({ count: 3, minRoll: 2, maxRoll: 3, suggestion: "2-3" });
    expect(rollStats([0])).toEqual({ count: 1, minRoll: 0, maxRoll: 0, suggestion: "" });
  });

  it("tidies a roll range and rejects anything else", () => {
    expect(normalizeRollRange(" 1 - 30 , 45;7 ")).toBe("1-30,45,7");
    expect(normalizeRollRange("30-1")).toBe("1-30");
    expect(normalizeRollRange("9-9")).toBe("9");
    expect(normalizeRollRange("")).toBeNull();
    expect(normalizeRollRange("1-30, abc")).toBeNull();
    expect(normalizeRollRange("0-5")).toBeNull();
  });

  it("keeps the name on a mark box short enough to print", () => {
    expect(componentLabel("CQ", "Creative Question")).toBe("CQ");
    expect(componentLabel("PART_A", "Part A")).toBe("Part A");
    expect(componentLabel("WRITTEN_PAPER_ONE", "Written Paper")).toBe("WP");
    expect(componentLabel("LONG-KEY-NAME", "   ")).toBe("LONG-KEY-NAME");
  });

  it("prints the calendar day whatever the server's time zone", () => {
    const stored = day("2026-12-20");
    expect(shortDate(stored)).toBe("20/12/26");
    expect(dateStamp(stored)).toBe("20-Dec-2026");
    expect(dayName(stored)).toBe("Sunday");
  });

  it("writes clock times in the 12-hour form", () => {
    expect(formatClock("10:00")).toBe("10:00 AM");
    expect(formatClock("13:30")).toBe("1:30 PM");
    expect(formatClock("00:15")).toBe("12:15 AM");
    expect(formatClock("12:00")).toBe("12:00 PM");
    expect(formatClock("whenever")).toBe("whenever");
    expect(timeRange("10:00", "13:30")).toBe("10:00 AM – 1:30 PM");
    expect(timeRange("10:00", null)).toBe("10:00 AM");
    expect(timeRange(null, null)).toBe("N/A");
  });
});
