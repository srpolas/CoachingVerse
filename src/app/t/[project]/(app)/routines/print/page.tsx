import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Print routine" };

export default async function RoutinePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string }>;
}) {
  const slug = (await params).project;
  const { examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exams = await prisma.exam.findMany({
    where: { projectId: project.id, deletedAt: null },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const exam = exams.find((row) => row.id === examId);

  const routines = exam
    ? await prisma.examRoutine.findMany({
        where: { projectId: project.id, examId: exam.id },
        include: { subject: { select: { name: true } } },
        orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
      })
    : [];

  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Print routine"
          description="A clean exam schedule you can print or save as PDF."
          actions={exam && routines.length > 0 ? <PrintButton /> : undefined}
        />
        <form method="get" className="flex flex-wrap items-center gap-2">
          <Select name="examId" defaultValue={examId} className="w-72">
            <option value="">Select an exam</option>
            {exams.map((row) => (
              <option key={row.id} value={row.id}>
                {row.class.name} — {row.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Load routine
          </Button>
        </form>
      </div>

      {exam ? (
        routines.length === 0 ? (
          <EmptyState
            title="No routine entries"
            description="Add subject dates and rooms on the routines page first."
          />
        ) : (
          <div className="rounded-xl border border-border bg-card p-6 print:border-black">
            <div className="text-center">
              <h1 className="text-lg font-bold">{orgName}</h1>
              <p className="text-sm text-muted-foreground">
                {exam.name} · {exam.class.name} · Exam routine
              </p>
            </div>
            <table className="mt-5 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-4 font-semibold">Date</th>
                  <th className="py-2 pr-4 font-semibold">Subject</th>
                  <th className="py-2 pr-4 font-semibold">Start</th>
                  <th className="py-2 pr-4 font-semibold">End</th>
                  <th className="py-2 font-semibold">Room</th>
                </tr>
              </thead>
              <tbody>
                {routines.map((routine) => (
                  <tr key={routine.id} className="border-b border-border/60">
                    <td className="py-2 pr-4">{formatDate(routine.examDate)}</td>
                    <td className="py-2 pr-4">
                      {routine.subject?.name ?? "General"}
                    </td>
                    <td className="py-2 pr-4">{routine.startTime ?? "—"}</td>
                    <td className="py-2 pr-4">{routine.endTime ?? "—"}</td>
                    <td className="py-2">{routine.roomNo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-6 text-center text-xs text-muted-foreground print:text-black">
              Students must bring their admit card and seat token.
            </p>
          </div>
        )
      ) : null}
    </div>
  );
}
