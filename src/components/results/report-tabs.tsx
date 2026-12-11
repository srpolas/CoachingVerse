import Link from "next/link";

export type ReportTab = "tabulation" | "standings" | "reports";

/**
 * Links between the result reports that keep the chosen exam, section and
 * group, so switching reports does not mean choosing them again.
 */
export function ReportTabs({
  active,
  query,
}: {
  active: ReportTab;
  query: { examId: string; houseId: string; group: string };
}) {
  const keep = new URLSearchParams();
  if (query.examId) keep.set("examId", query.examId);
  if (query.houseId) keep.set("houseId", query.houseId);
  if (query.group) keep.set("group", query.group);
  const suffix = keep.size > 0 ? `?${keep.toString()}` : "";

  const tabs: Array<{ key: ReportTab; href: string; label: string }> = [
    { key: "tabulation", href: `/results${suffix}`, label: "Tabulation sheet" },
    { key: "standings", href: `/standings${suffix}`, label: "Standings" },
    { key: "reports", href: `/reports${suffix}`, label: "Analysis reports" },
  ];

  return (
    <nav className="flex flex-wrap items-center gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${
            active === tab.key
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/70"
          }`}
        >
          {tab.label}
        </Link>
      ))}
      {query.examId ? (
        <Link
          href={`/results/print${suffix}`}
          className="ml-auto text-sm font-medium text-primary hover:underline"
          target="_blank"
        >
          Print all marksheets
        </Link>
      ) : null}
    </nav>
  );
}
