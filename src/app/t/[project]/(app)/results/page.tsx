import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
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

export const metadata = { title: "Results" };

export default async function ResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; examId?: string }>;
}) {
  const slug = (await params).project;
  const { classId = "", examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
  });
  const exams = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      ...(classId ? { classId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { class: { select: { name: true } } },
  });

  const results = examId ? await getExamResults(project.id, examId) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Results & tabulation"
        description="One grading engine: components, 4th subject bonus, bound papers and merit ranking."
        actions={<PrintButton label="Print tabulation" />}
      />

      <form method="get" className="no-print flex flex-wrap items-center gap-2">
        <Select name="classId" defaultValue={classId} className="w-44">
          <option value="">All classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </Select>
        <Select name="examId" defaultValue={examId} className="w-72">
          <option value="">Select an exam</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.class.name} — {exam.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          Load results
        </Button>
      </form>

      {results ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={results.exam.mainResultPublished ? "success" : "warning"}>
              {results.exam.mainResultPublished ? "Published" : "Draft"}
            </Badge>
            <Badge tone="outline">{results.exam.className}</Badge>
            <Badge tone="outline">{results.rows.length} students</Badge>
            <span className="text-xs text-muted-foreground">
              * fourth subject · bound papers count once in GPA
            </span>
          </div>

          <Table>
            <THead>
              <TR>
                <TH>Pos</TH>
                <TH>Roll</TH>
                <TH>Student</TH>
                {results.subjects.map((subject) => (
                  <TH key={subject.subjectId} className="text-center">
                    {subject.code ?? subject.name}
                  </TH>
                ))}
                <TH className="text-right">Total</TH>
                <TH className="text-center">GPA</TH>
                <TH className="text-center">Result</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {results.rows.length === 0 ? (
                <EmptyRow colSpan={7 + results.subjects.length} message="No students in this exam." />
              ) : (
                results.rows.map((row) => {
                  const cellMap = new Map(row.cells.map((cell) => [cell.subjectId, cell]));
                  return (
                    <TR key={row.id}>
                      <TD className="font-medium">{row.position || "—"}</TD>
                      <TD>{row.roll}</TD>
                      <TD>
                        <Link
                          href={`/students/${row.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {row.name}
                        </Link>
                      </TD>
                      {results.subjects.map((subject) => {
                        const cell = cellMap.get(subject.subjectId);
                        return (
                          <TD key={subject.subjectId} className="text-center">
                            {cell ? (
                              <span
                                className={
                                  cell.passed ? "" : "font-medium text-rose-600"
                                }
                              >
                                {cell.totalMark}
                                {cell.type === "FOURTH" ? "*" : ""}
                                <span className="block text-[10px] text-muted-foreground">
                                  {cell.grade}
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TD>
                        );
                      })}
                      <TD className="text-right font-medium">{row.overall.totalMarks}</TD>
                      <TD className="text-center font-semibold">{row.overall.gpa.toFixed(2)}</TD>
                      <TD className="text-center">
                        <Badge tone={row.overall.status === "PASS" ? "success" : "danger"}>
                          {row.overall.status}
                        </Badge>
                      </TD>
                      <TD className="no-print text-right">
                        <Link
                          href={`/results/${row.id}?examId=${results.exam.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Marksheet
                        </Link>
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </>
      ) : null}
    </div>
  );
}
