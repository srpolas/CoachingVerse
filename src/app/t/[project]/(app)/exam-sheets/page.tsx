import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Exam sheets" };

const SHEETS = [
  {
    href: "/exam-sheets/attendance",
    title: "Attendance sheet",
    body: "A signature column for every subject, one row per student, with a line to count who was present.",
  },
  {
    href: "/exam-sheets/marks",
    title: "Mark input sheet",
    body: "Blank sheets for the exam hall: 60 students per page with a box for each marked component.",
  },
  {
    href: "/exam-sheets/student-attendance",
    title: "Student attendance sheet",
    body: "A signature page for each student, covering two exams of the year.",
  },
  {
    href: "/routines",
    title: "Dates and rooms",
    body: "Set each subject's exam date, time and room, and allocate rolls to rooms for seat tokens and admit cards.",
  },
];

export default async function ExamSheetsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exam sheets"
        description="Blank sheets to print for the exam hall and the marking room."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {SHEETS.map((sheet) => (
          <Link
            key={sheet.href}
            href={sheet.href}
            className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-muted/40"
          >
            <span className="flex items-center gap-2 font-semibold">
              <FileText className="h-4 w-4 text-primary" /> {sheet.title}
            </span>
            <p className="mt-1 text-sm text-muted-foreground">{sheet.body}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
