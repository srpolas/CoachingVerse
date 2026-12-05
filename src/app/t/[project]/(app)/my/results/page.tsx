import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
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
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent } from "@/lib/portal";
import {
  findStudentResult,
  getExamResults,
  type StudentResultRow,
  type SubjectColumn,
} from "@/lib/results";

export const metadata = { title: "My results" };
export const dynamic = "force-dynamic";

export default async function PortalResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string }>;
}) {
  const { project: slug } = await params;
  const { examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT"]);

  const student = await loadPortalStudent(session);
  if (!student) {
    return (
      <div className="space-y-4">
        <PageHeader title="My results" />
        <p className="text-sm text-muted-foreground">
          No student profile is linked to this account. Please contact the office.
        </p>
      </div>
    );
  }

  const exams = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      classId: student.classId,
      deletedAt: null,
      OR: [{ mainResultPublished: true }, { classTestResultPublished: true }],
    },
    orderBy: { createdAt: "desc" },
  });

  let row: StudentResultRow | null = null;
  let subjects: SubjectColumn[] = [];
  let examName = "";

  if (examId) {
    const exam = exams.find((item) => item.id === examId);
    if (exam) {
      examName = exam.name;
      const data = await getExamResults(project.id, exam.id);
      const found = data ? findStudentResult(data, student.id) : undefined;
      if (found && !found.incomplete) {
        row = found;
        subjects = data!.subjects;
      }
    }
  }

  // Growth over time: every published result, oldest first.
  const progress: Array<{
    examId: string;
    name: string;
    gpa: number;
    totalMarks: number;
    position: number;
    status: string;
  }> = [];
  for (const exam of [...exams].reverse()) {
    const data = await getExamResults(project.id, exam.id);
    const found = data ? findStudentResult(data, student.id) : undefined;
    if (!found || found.incomplete) continue;
    progress.push({
      examId: exam.id,
      name: exam.name,
      gpa: found.overall.gpa,
      totalMarks: found.overall.totalMarks,
      position: found.position,
      status: found.overall.status,
    });
  }
  const bestGpa = progress.reduce((best, item) => Math.max(best, item.gpa), 0);
  const averageGpa =
    progress.length > 0
      ? progress.reduce((sum, item) => sum + item.gpa, 0) / progress.length
      : 0;
  const trend =
    progress.length >= 2
      ? progress[progress.length - 1].gpa - progress[0].gpa
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="My results" description="Published exam results and your progress over time." />

      {progress.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">My growth</h2>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">Exams completed</p>
              <p className="text-lg font-semibold">{progress.length}</p>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">Average GPA</p>
              <p className="text-lg font-semibold">{averageGpa.toFixed(2)}</p>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">Best GPA</p>
              <p className="text-lg font-semibold">{bestGpa.toFixed(2)}</p>
            </div>
          </div>
          <div className="mb-4 flex items-end gap-2" aria-hidden>
            {[...progress].reverse().map((item, index) => {
              const height = Math.max(6, Math.round((item.gpa / 5) * 72));
              return (
                <div key={item.examId} className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">
                    {item.gpa.toFixed(2)}
                  </span>
                  <div
                    className="w-8 rounded-t bg-primary/80"
                    style={{ height: `${height}px`, opacity: 1 - index * 0.08 }}
                    title={`${item.name}: ${item.gpa.toFixed(2)}`}
                  />
                  <span className="w-16 truncate text-[10px] text-muted-foreground">
                    {item.name}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {progress.length >= 2
              ? trend > 0
                ? `Up ${trend.toFixed(2)} GPA since your first published exam.`
                : trend < 0
                  ? `Down ${Math.abs(trend).toFixed(2)} GPA since your first published exam.`
                  : "GPA is level with your first published exam."
              : "Results from more exams will show your trend here."}
          </p>
        </Card>
      ) : null}
      <form method="get" className="flex flex-wrap items-center gap-2">
        <Select name="examId" defaultValue={examId} className="w-72">
          <option value="">Select an exam</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          View result
        </Button>
      </form>

      {exams.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No results have been published yet.
        </p>
      ) : null}

      {row ? (
        <div className="rounded-xl border border-border bg-card p-6 print:border-black">
          <div className="text-center">
            <h1 className="text-lg font-bold">
              {project.settings?.orgName ?? project.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {examName} · {student.class.name} · Marksheet
            </p>
          </div>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <p>
              <span className="text-muted-foreground">Name:</span>{" "}
              <span className="font-medium">{student.name}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Roll:</span> {student.roll}
            </p>
            <p>
              <span className="text-muted-foreground">Section:</span>{" "}
              {student.house?.name ?? "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Code:</span> {student.code}
            </p>
          </div>
          <Table className="mt-5">
            <THead>
              <TR>
                <TH>Subject</TH>
                <TH>Full mark</TH>
                <TH>Marks</TH>
                <TH>Grade</TH>
                <TH>GP</TH>
              </TR>
            </THead>
            <TBody>
              {subjects.map((subject) => {
                const cell = row!.cells.find(
                  (item) => item.subjectId === subject.subjectId,
                );
                if (!cell) return null;
                return (
                  <TR key={subject.subjectId}>
                    <TD className="font-medium">{subject.name}</TD>
                    <TD>{subject.fullMark}</TD>
                    <TD>{cell.totalMark}</TD>
                    <TD>{cell.grade}</TD>
                    <TD>{cell.gradePoint}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          <div className="mt-5 grid gap-2 text-sm sm:grid-cols-3">
            <p>
              Total: <span className="font-medium">{row.overall.totalMarks}</span>
            </p>
            <p>
              GPA:{" "}
              <span className="font-semibold">{row.overall.gpa.toFixed(2)}</span>
            </p>
            <p>
              Position: <span className="font-medium">{row.position || "—"}</span>
            </p>
          </div>
          <div className="no-print mt-6">
            <PrintButton label="Print marksheet" />
          </div>
        </div>
      ) : examId ? (
        <p className="text-sm text-muted-foreground">
          Result is not available yet.
        </p>
      ) : null}
    </div>
  );
}
