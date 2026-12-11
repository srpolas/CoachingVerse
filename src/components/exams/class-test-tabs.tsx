import Link from "next/link";

export type ClassTestTab = "routine" | "tokens" | "sheets" | "reports";

const TABS: Array<{ key: ClassTestTab; href: string; label: string }> = [
  { key: "routine", href: "/class-tests/routines", label: "Routine" },
  { key: "tokens", href: "/class-test-tokens", label: "Seat tokens" },
  { key: "sheets", href: "/class-test-sheets/attendance", label: "Sheets" },
  { key: "reports", href: "/class-test-reports", label: "Reports" },
];

/** Links between the class-test pages that keep the chosen class, exam, section and routine. */
export function ClassTestTabs({
  active,
  query,
}: {
  active: ClassTestTab;
  query: { classId?: string; examId?: string; houseId?: string; suffix?: string };
}) {
  const params = new URLSearchParams();
  for (const key of ["classId", "examId", "houseId", "suffix"] as const) {
    if (query[key]) params.set(key, query[key]);
  }
  const text = params.toString();

  return (
    <nav className="no-print flex flex-wrap gap-2">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={text ? `${tab.href}?${text}` : tab.href}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${
            active === tab.key
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/70"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** The class-test query as a string, for links that leave these pages and come back. */
export function classTestQuery(query: {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
}) {
  const params = new URLSearchParams();
  for (const key of ["classId", "examId", "houseId", "suffix"] as const) {
    if (query[key]) params.set(key, query[key]);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}
