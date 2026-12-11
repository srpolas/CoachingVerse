import type { Gender, GroupType, Religion } from "@prisma/client";
import { resolveRoom, type RoomAllocation } from "@/lib/exam-rooms";

/** What the printed exam sheets need to know about one student. */
export type SheetStudent = {
  id: string;
  code: string;
  name: string;
  roll: number;
  houseId: string;
  houseName: string;
  group: GroupType;
  gender: Gender | null;
  religion: Religion | null;
  photoUrl: string | null;
  /** The student's own subject list; empty when they take every subject. */
  subjects: Array<{ subjectId: string; type: string }>;
};

export type SheetSubject = {
  subjectId: string;
  name: string;
  code: string | null;
  /** Labels of the marked components, in marking order. */
  components: string[];
};

export type SheetRoutine = {
  id: string;
  subjectId: string | null;
  houseId: string | null;
  examDate: Date | null;
  startTime: string | null;
  endTime: string | null;
  roomNo: string | null;
  gender: Gender | null;
  religion: Religion | null;
  rollRange: string | null;
};

export type SheetFilters = {
  houseId?: string | null;
  group?: GroupType | null;
  gender?: Gender | null;
  religion?: Religion | null;
  startRoll?: number | null;
  endRoll?: number | null;
};

type Filterable = Pick<
  SheetStudent,
  "houseId" | "group" | "gender" | "religion" | "roll"
>;

/** What a roll hint needs to know about each student of an exam. */
export type RosterStudent = Filterable;

/** Narrows a roster by section, group, gender, religion and an inclusive roll range. */
export function filterStudents<T extends Filterable>(
  students: T[],
  filters: SheetFilters,
): T[] {
  return students.filter(
    (student) =>
      (!filters.houseId || student.houseId === filters.houseId) &&
      (!filters.group || student.group === filters.group) &&
      (!filters.gender || student.gender === filters.gender) &&
      (!filters.religion || student.religion === filters.religion) &&
      (filters.startRoll == null || student.roll >= filters.startRoll) &&
      (filters.endRoll == null || student.roll <= filters.endRoll),
  );
}

/**
 * What goes at the top of a mark box: the component's own name when it is
 * short enough to print, otherwise its key ("CQ") or its initials.
 */
export function componentLabel(key: string, label: string): string {
  const name = label.trim();
  if (!name) return key;
  if (name.length <= 8) return name;
  if (key.length <= 6) return key;
  const initials = name
    .split(/\s+/)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return initials || key;
}

/** True when a student sits a subject: they listed it, or have no list of their own. */
export function takesSubject(
  student: Pick<SheetStudent, "subjects">,
  subjectId: string,
): boolean {
  return (
    student.subjects.length === 0 ||
    student.subjects.some((row) => row.subjectId === subjectId)
  );
}

/**
 * Subjects with a column on a sheet: those taken by at least one of the
 * listed students, in exam date order. Subjects without a date yet keep their
 * exam order and come last.
 */
export function sheetSubjects(
  subjects: SheetSubject[],
  routines: SheetRoutine[],
  students: Pick<SheetStudent, "subjects">[],
): SheetSubject[] {
  const firstDate = new Map<string, number>();
  for (const routine of routines) {
    if (!routine.subjectId || !routine.examDate) continue;
    const time = routine.examDate.getTime();
    const known = firstDate.get(routine.subjectId);
    if (known == null || time < known) firstDate.set(routine.subjectId, time);
  }
  return subjects
    .map((subject, order) => ({ subject, order }))
    .filter(({ subject }) =>
      students.some((student) => takesSubject(student, subject.subjectId)),
    )
    .sort((a, b) => {
      const dateA = firstDate.get(a.subject.subjectId);
      const dateB = firstDate.get(b.subject.subjectId);
      if (dateA == null && dateB == null) return a.order - b.order;
      if (dateA == null) return 1;
      if (dateB == null) return -1;
      return dateA - dateB || a.order - b.order;
    })
    .map(({ subject }) => subject);
}

/**
 * The routine a student sits a subject in: their own section's arrangement
 * when there is one, otherwise the arrangement for the whole class.
 */
export function routineFor(
  routines: SheetRoutine[],
  subjectId: string,
  houseId: string | null,
): SheetRoutine | null {
  const forSubject = routines.filter((row) => row.subjectId === subjectId);
  const own = forSubject.filter((row) => row.houseId && row.houseId === houseId);
  const general = forSubject.filter((row) => !row.houseId);
  const pool = own.length > 0 ? own : general;
  // The latest entry entered wins when there are several.
  return pool.length > 0 ? pool[pool.length - 1] : null;
}

/** Room allocations are the routine rows that carry a roll range instead of a subject. */
export function roomAllocations(routines: SheetRoutine[]): RoomAllocation[] {
  return routines
    .filter((row) => !row.subjectId && row.rollRange && row.roomNo)
    .map((row) => ({
      houseId: row.houseId,
      gender: row.gender,
      religion: row.religion,
      rollRange: row.rollRange,
      roomNo: row.roomNo,
    }));
}

/** The room a student sits in, from the exam's room allocations; "N/A" when none applies. */
export function studentRoom(
  routines: SheetRoutine[],
  student: Pick<SheetStudent, "houseId" | "gender" | "religion" | "roll">,
): string {
  return resolveRoom(roomAllocations(routines), student) ?? "N/A";
}

export type AdmitScheduleRow = {
  subjectId: string;
  name: string;
  code: string | null;
  date: Date | null;
  startTime: string | null;
  endTime: string | null;
  /** The student takes this subject as their fourth subject. */
  fourth: boolean;
};

/**
 * What a student sits, in date order, for the table on their admit card: the
 * subjects they take that already have a date.
 */
export function admitSchedule(
  subjects: SheetSubject[],
  routines: SheetRoutine[],
  student: Pick<SheetStudent, "houseId" | "subjects">,
): AdmitScheduleRow[] {
  return subjects
    .filter((subject) => takesSubject(student, subject.subjectId))
    .flatMap((subject) => {
      const routine = routineFor(routines, subject.subjectId, student.houseId);
      if (!routine) return [];
      return [{
        subjectId: subject.subjectId,
        name: subject.name,
        code: subject.code,
        date: routine.examDate,
        startTime: routine.startTime,
        endTime: routine.endTime,
        fourth: student.subjects.some(
          (row) => row.subjectId === subject.subjectId && row.type === "FOURTH",
        ),
      }];
    })
    .sort(
      (a, b) =>
        (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) ||
        (a.startTime ?? "").localeCompare(b.startTime ?? ""),
    );
}

/** Splits a list into fixed-size pages, e.g. 60 students per mark input sheet. */
export function pagesOf<T>(items: T[], perPage: number): T[][] {
  const size = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    pages.push(items.slice(index, index + size));
  }
  return pages;
}

/**
 * Count, lowest and highest roll of a group of students, for room planning.
 * A student without a roll is counted but cannot be ranged, so they do not
 * set the bounds.
 */
export function rollStats(rolls: number[]) {
  const ranged = rolls.filter((roll) => roll > 0);
  const count = rolls.length;
  const minRoll = ranged.length > 0 ? Math.min(...ranged) : 0;
  const maxRoll = ranged.length > 0 ? Math.max(...ranged) : 0;
  return {
    count,
    minRoll,
    maxRoll,
    suggestion:
      ranged.length === 0 ? "" : minRoll === maxRoll ? String(minRoll) : `${minRoll}-${maxRoll}`,
  };
}

/** dd/MM/yy, the short date printed above a signature column. */
// Exam dates are calendar dates kept at midnight UTC, so their day is read
// in UTC whatever the server's time zone.
export function shortDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${String(date.getUTCFullYear()).slice(-2)}`;
}

/** 11-Dec-2026 */
export function dateStamp(date: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${date.getUTCDate()}-${months[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayName(date: Date): string {
  return WEEKDAYS[date.getUTCDay()];
}

/** "13:30" becomes "1:30 PM"; anything that is not a clock time is returned as it is. */
export function formatClock(time: string | null | undefined): string {
  if (!time) return "";
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time.trim());
  if (!match) return time;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${match[2]} ${suffix}`;
}

/** "10:00 AM – 1:00 PM", or whatever is known when only one time was given. */
export function timeRange(start: string | null, end: string | null): string {
  const from = formatClock(start);
  const to = formatClock(end);
  if (from && to) return `${from} – ${to}`;
  return from || to || "N/A";
}
