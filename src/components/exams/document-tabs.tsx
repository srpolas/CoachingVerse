import Link from "next/link";

type Query = Record<string, string | false | null | undefined>;

function withQuery(href: string, query: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${href}?${text}` : href;
}

function Tabs({
  items,
}: {
  items: Array<{ href: string; label: string; active: boolean }>;
}) {
  return (
    <nav className="no-print flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${
            item.active
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/70"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export type ExamSheetTab = "attendance" | "marks" | "student";

/** Links between the exam sheets that keep the chosen exam and filters. */
export function ExamSheetTabs({
  active,
  query,
}: {
  active: ExamSheetTab;
  query: {
    classId?: string;
    examId?: string;
    houseId?: string;
    group?: string;
    gender?: string;
    religion?: string;
  };
}) {
  const keep: Query = {
    examId: query.examId,
    houseId: query.houseId,
    group: query.group,
    gender: query.gender,
    religion: query.religion,
  };
  return (
    <Tabs
      items={[
        {
          href: withQuery("/exam-sheets/attendance", keep),
          label: "Attendance sheet",
          active: active === "attendance",
        },
        {
          href: withQuery("/exam-sheets/marks", keep),
          label: "Mark input sheet",
          active: active === "marks",
        },
        {
          href: withQuery("/exam-sheets/student-attendance", { classId: query.classId }),
          label: "Student attendance sheet",
          active: active === "student",
        },
      ]}
    />
  );
}

export type RoutineTab = "dates" | "rooms";

/** The two halves of the routines page: subject dates and room allocation. */
export function RoutineTabs({
  active,
  examId,
}: {
  active: RoutineTab;
  examId: string;
}) {
  return (
    <Tabs
      items={[
        {
          href: `/routines?examId=${encodeURIComponent(examId)}`,
          label: "Subject dates",
          active: active === "dates",
        },
        {
          href: `/routines?examId=${encodeURIComponent(examId)}&tab=rooms`,
          label: "Room allocation",
          active: active === "rooms",
        },
      ]}
    />
  );
}
