import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/attendance", label: "Overview" },
  { href: "/attendance/digital", label: "Digital" },
  { href: "/attendance/subjects", label: "Subjects" },
  { href: "/attendance/teachers", label: "Teachers" },
  { href: "/attendance/staff", label: "Staff" },
  { href: "/attendance/schedules", label: "Timings" },
  { href: "/attendance/reports", label: "Reports" },
];

/** Links between the attendance pages; `active` is the href of the current one. */
export function AttendanceTabs({ active }: { active: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            "rounded-full px-3 py-1.5 text-sm font-medium",
            tab.href === active
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-muted/70",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
