import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Seat tokens" };

export default async function SeatTokensPage({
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

  const tokens = exam
    ? await prisma.examToken.findMany({
        where: { projectId: project.id, examId: exam.id },
        include: {
          student: {
            include: {
              house: { select: { name: true } },
              class: { select: { name: true } },
            },
          },
        },
        orderBy: { tokenNumber: "asc" },
      })
    : [];

  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Seat tokens"
          description="Printable token slips for an exam."
          actions={exam ? <PrintButton label="Print tokens" /> : undefined}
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
            Load tokens
          </Button>
        </form>
      </div>

      {exam ? (
        tokens.length === 0 ? (
          <EmptyState
            title="No tokens yet"
            description="Generate admit cards for this exam first — tokens are created with them."
          />
        ) : (
          <>
            <div className="no-print text-sm text-muted-foreground">
              {tokens.length} token(s) for {exam.name} · {exam.class.name}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
              {tokens.map((token) => (
                <div
                  key={token.id}
                  className="rounded-xl border border-border bg-card p-4 print:border-black"
                >
                  <p className="text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {orgName}
                  </p>
                  <p className="mt-1 text-center text-sm font-medium">
                    {exam.name} — {exam.class.name}
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    <p className="font-semibold">{token.student.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Roll {token.student.roll} ·{" "}
                      {token.student.house?.name ?? "—"}
                    </p>
                    {exam.startDate ? (
                      <p className="text-xs text-muted-foreground">
                        {formatDate(exam.startDate)}
                        {exam.endDate ? ` – ${formatDate(exam.endDate)}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <p className="mt-3 border-t border-dashed border-border pt-2 text-center">
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Seat token
                    </span>
                    <span className="ml-2 font-mono text-lg font-bold">
                      {token.tokenNumber}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
