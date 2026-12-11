import type { ClassType, GroupType } from "@prisma/client";

/**
 * Shared shape of a subject's assessment component. The same row is edited in
 * the subject form and persisted by the academic server actions.
 */
export type ComponentRow = {
  key: string;
  label: string;
  total: number;
  pass: number;
  convertTo: number | null;
  convertPass: number | null;
  includeClassTest: boolean;
  active: boolean;
};

/** Marks already recorded for a component, keyed by component code. */
export type RecordedMarks = Record<
  string,
  { students: number; entries: number }
>;

export const GROUP_OPTIONS: Array<{ value: GroupType; label: string }> = [
  { value: "SCIENCE", label: "Science" },
  { value: "HUMANITIES", label: "Humanities" },
  { value: "BUSINESS_STUDIES", label: "Business studies" },
];

export const CLASS_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "NOT_ASSIGN", label: "Not assigned" },
  { value: "INDIVIDUAL", label: "Individual" },
  { value: "COMMON", label: "Common" },
];

export function classTypeLabel(value: ClassType): string {
  switch (value) {
    case "NOT_ASSIGN":
      return "Not assigned";
    case "INDIVIDUAL":
      return "Individual";
    case "COMMON":
      return "Common";
  }
}

export const STUDENT_SUBJECT_TYPES = [
  "MAJOR",
  "FOURTH",
  "ADDITIONAL",
] as const;

export type StudentSubjectType = (typeof STUDENT_SUBJECT_TYPES)[number];

export function groupLabel(group: GroupType | null | undefined): string {
  if (!group) return "All";
  switch (group) {
    case "COMMON":
      return "Common";
    case "SCIENCE":
      return "Science";
    case "HUMANITIES":
      return "Humanities";
    case "BUSINESS_STUDIES":
      return "Business studies";
  }
}

/** Every group a subject applies to; an empty list means all groups. */
export function subjectGroups(subject: {
  groups: GroupType[];
  group: GroupType;
}): GroupType[] {
  const list = subject.groups.length > 0 ? subject.groups : [subject.group];
  return list.includes("COMMON") ? ["COMMON"] : [...list].sort();
}

export function defaultComponentRows(): ComponentRow[] {
  return [
    {
      key: "CQ",
      label: "Creative Question",
      total: 70,
      pass: 23,
      convertTo: 70,
      convertPass: 23,
      includeClassTest: true,
      active: true,
    },
    {
      key: "MCQ",
      label: "Multiple Choice",
      total: 30,
      pass: 10,
      convertTo: 30,
      convertPass: 10,
      includeClassTest: false,
      active: true,
    },
  ];
}

export function emptyComponentRow(): ComponentRow {
  return {
    key: "",
    label: "",
    total: 0,
    pass: 0,
    convertTo: null,
    convertPass: null,
    includeClassTest: false,
    active: true,
  };
}

export function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Validates the component list posted by the editors. */
export function parseComponentRows(
  raw: unknown,
): { ok: true; rows: ComponentRow[] } | { ok: false; error: string } {
  let source: unknown = raw;
  if (typeof raw === "string") {
    try {
      source = JSON.parse(raw);
    } catch {
      return { ok: false, error: "Could not read the component list." };
    }
  }
  if (!Array.isArray(source)) {
    return { ok: false, error: "Could not read the component list." };
  }
  if (source.length === 0) {
    return { ok: false, error: "Add at least one assessment component." };
  }

  const rows: ComponentRow[] = [];
  const seenKeys = new Set<string>();
  const fail = (error: string) => ({ ok: false as const, error });
  for (const entry of source) {
    if (!entry || typeof entry !== "object") {
      return fail("Could not read the component list.");
    }
    const item = entry as Record<string, unknown>;
    const key = String(item.key ?? "").trim().toUpperCase();
    const label = String(item.label ?? "").trim();
    if (!key || !label) {
      return fail("Each component needs a code and a label.");
    }
    if (seenKeys.has(key)) {
      return fail(`Component code "${key}" is used more than once.`);
    }
    seenKeys.add(key);
    const total = normalizeNumber(item.total);
    const pass = normalizeNumber(item.pass);
    if (total === null || total <= 0) {
      return fail("Component totals must be greater than zero.");
    }
    if (pass === null || pass < 0) {
      return fail("Component pass marks cannot be negative.");
    }
    const convertTo = normalizeNumber(item.convertTo);
    const convertPass = normalizeNumber(item.convertPass);
    if (convertTo !== null && convertTo <= 0) {
      return fail("Converted totals must be greater than zero.");
    }
    if (convertPass !== null && convertPass < 0) {
      return fail("Converted pass marks cannot be negative.");
    }
    rows.push({
      key,
      label,
      total,
      pass,
      convertTo,
      convertPass,
      includeClassTest: Boolean(item.includeClassTest),
      active: item.active === undefined ? true : Boolean(item.active),
    });
  }
  return { ok: true, rows };
}

/** Reads a JSON array of ids posted as a hidden field. */
export function parseIdList(raw: FormDataEntryValue | null): string[] {
  if (raw === null) return [];
  if (typeof raw !== "string") return [];
  const text = raw.trim();
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.map((value) => String(value))));
  } catch {
    return [];
  }
}
