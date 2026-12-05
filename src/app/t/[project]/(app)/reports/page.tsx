import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { getExamResults } from "@/lib/results";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Exam reports" };

const GRADES = ["A+", "A", "A-", "B", "C", "D", "F"] as const;

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string; top?: string }>;
}) {
  const slug = (await params).project;
  const { examId = "", top = "10" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exams = await prisma.exam.findMany({
    where: { projectId: project.id, deletedAt: null },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const exam = exams.find((row) => row.id === examId);
  const results = exam ? await getExamResults(project.id, exam.id) : null;

  const complete = (results?.rows ?? []).filter((row) => !row.incomplete);
  const failed = complete.filter((row) => row.overall.status === "FAIL");
  const topN = Math.max(1, Math.min(100, Number(top) || 10));

  const subjectStats =
    results?.subjects.map((subject) => {
      const counts = Object.fromEntries(GRADES.map((grade) => [grade, 0]));
      let entered = 0;
      for (const row of results.rows) {
        const cell = row.cells.find((item) => item.subjectId === subject.subjectId);
        if (!cell || !cell.entered) continue;
        entered += 1;
        if (cell.grade in counts) counts[cell.grade] += 1;
      }
      return { ...subject, counts, entered };
    }) ?? [];

  return (
    <div className="space-y-8">
      <div className="no-print">
        <PageHeader
          title="Exam reports"
          description="Fail list, subject-wise grade counts and top performers."
          actions={exam ? <PrintButton /> : undefined}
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
          <Select name="top" defaultValue={String(topN)} className="w-32">
            {[5, 10, 20, 50].map((value) => (
              <option key={value} value={value}>
                Top {value}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Run reports
          </Button>
        </form>
      </div>

      {!exam || !results ? null : (
        <>
          <div className="text-sm text-muted-foreground">
            {exam.name} · {exam.class.name} · {complete.length} complete result(s)
            {results.rows.length - complete.length > 0
              ? ` · ${results.rows.length - complete.length} awaiting marks`
              : ""}
            {exam.startDate ? ` · ${formatDate(exam.startDate)}` : ""}
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Top {topN}</h2>
            <Table>
              <THead>
                <TR>
                  <TH>Position</TH>
                  <TH>Roll</TH>
                  <TH>Student</TH>
                  <TH>Section</TH>
                  <TH>GPA</TH>
                  <TH>Total</TH>
                </TR>
              </THead>
              <TBody>
                {complete.length === 0 ? (
                  <EmptyRow colSpan={6} message="No complete results yet." />
                ) : (
                  complete.slice(0, topN).map((row) => (
                    <TR key={row.id}>
                      <TD className="font-medium">{row.position}</TD>
                      <TD>{row.roll}</TD>
                      <TD>{row.name}</TD>
                      <TD>{row.houseName}</TD>
                      <TD>{row.overall.gpa.toFixed(2)}</TD>
                      <TD>{row.overall.totalMarks}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">
              Fail list ({failed.length})
            </h2>
            <Table>
              <THead>
                <TR>
                  <TH>Roll</TH>
                  <TH>Student</TH>
                  <TH>Failed subject(s)</TH>
                  <TH>GPA</TH>
                </TR>
              </THead>
              <TBody>
                {failed.length === 0 ? (
                  <EmptyRow colSpan={4} message="No failures. Nice." />
                ) : (
                  failed.map((row) => {
                    const failedSubjects = row.cells
                      .filter((cell) => cell.entered && !cell.passed)
                      .map((cell) => {
                        const subject = results.subjects.find(
                          (item) => item.subjectId === cell.subjectId,
                        );
                        return subject?.name ?? cell.subjectId;
                      });
                    return (
                      <TR key={row.id}>
                        <TD>{row.roll}</TD>
                        <TD className="font-medium">{row.name}</TD>
                        <TD className="max-w-md whitespace-normal text-xs">
                          {failedSubjects.join(", ") || "—"}
                        </TD>
                        <TD>{row.overall.gpa.toFixed(2)}</TD>
                      </TR>
                    );
                  })
                )}
              </TBody>
            </Table>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Subject-wise grades</h2>
            <Table>
              <THead>
                <TR>
                  <TH>Subject</TH>
                  {GRADES.map((grade) => (
                    <TH key={grade}>{grade}</TH>
                  ))}
                  <TH>Entered</TH>
                </TR>
              </THead>
              <TBody>
                {subjectStats.length === 0 ? (
                  <EmptyRow colSpan={9} message="No subjects in this exam." />
                ) : (
                  subjectStats.map((subject) => (
                    <TR key={subject.subjectId}>
                      <TD className="font-medium">{subject.name}</TD>
                      {GRADES.map((grade) => (
                        <TD key={grade}>{subject.counts[grade]}</TD>
                      ))}
                      <TD>{subject.entered}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </section>
        </>
      )}
    </div>
  );
}
