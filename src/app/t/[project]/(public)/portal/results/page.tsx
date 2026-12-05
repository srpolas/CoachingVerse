import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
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
import {
  findStudentResult,
  getExamResults,
  type StudentResultRow,
  type SubjectColumn,
} from "@/lib/results";

export const metadata = { title: "Results" };
export const dynamic = "force-dynamic";

type StudentLite = {
  id: string;
  name: string;
  code: string;
  roll: number;
  house: { name: string } | null;
  class: { name: string };
};

export default async function PublicResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string; code?: string }>;
}) {
  const { project: slug } = await params;
  const { examId = "", code = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  // Only exams whose result the office has explicitly published.
  const exams = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ mainResultPublished: true }, { classTestResultPublished: true }],
    },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  let view: {
    examName: string;
    className: string;
    student: StudentLite;
    row: StudentResultRow;
    subjects: SubjectColumn[];
  } | null = null;
  let error = "";

  if (examId && code.trim()) {
    const exam = exams.find((row) => row.id === examId);
    if (!exam) {
      error = "That exam is not published.";
    } else {
      const student = await prisma.student.findFirst({
        where: { projectId: project.id, code: code.trim(), deletedAt: null },
        include: {
          house: { select: { name: true } },
          class: { select: { name: true } },
        },
      });
      if (!student || student.classId !== exam.classId) {
        error = "No student with that code in this exam's class.";
      } else {
        const data = await getExamResults(project.id, exam.id);
        const found = data ? findStudentResult(data, student.id) : undefined;
        if (!found || found.incomplete) {
          error = "Result is not available yet.";
        } else if (data) {
          view = {
            examName: exam.name,
            className: exam.class.name,
            student,
            row: found,
            subjects: data.subjects,
          };
        }
      }
    }
  }

  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Exam results"
          description="Published results — enter your student code."
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Exam
            <Select name="examId" defaultValue={examId} className="w-72">
              <option value="">Select an exam</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.class.name} — {exam.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Student code
            <Input
              name="code"
              defaultValue={code}
              placeholder="e.g. 2026001"
              className="w-44"
            />
          </label>
          <Button type="submit">View result</Button>
        </form>
        {error ? (
          <p className="text-sm text-rose-700">{error}</p>
        ) : null}
        {exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No results have been published yet.
          </p>
        ) : null}
      </div>

      {view ? (
        <div className="rounded-xl border border-border bg-card p-6 print:border-black">
          <div className="text-center">
            <h1 className="text-lg font-bold">{orgName}</h1>
            <p className="text-sm text-muted-foreground">
              {view.examName} · {view.className} · Marksheet
            </p>
          </div>

          <div className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
            <p>
              <span className="text-muted-foreground">Name:</span>{" "}
              <span className="font-medium">{view.student.name}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Code:</span>{" "}
              {view.student.code}
            </p>
            <p>
              <span className="text-muted-foreground">Roll:</span>{" "}
              {view.student.roll}
            </p>
            <p>
              <span className="text-muted-foreground">Section:</span>{" "}
              {view.student.house?.name ?? "—"}
            </p>
          </div>

          <Table className="mt-5">
            <THead>
              <TR>
                <TH>Subject</TH>
                <TH>Full mark</TH>
                <TH>Marks</TH>
                <TH>Grade</TH>
                <TH>Grade point</TH>
              </TR>
            </THead>
            <TBody>
              {view.subjects.length === 0 ? (
                <EmptyRow colSpan={5} message="No subjects." />
              ) : (
                view.subjects.map((subject) => {
                  const cell = view!.row.cells.find(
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
                })
              )}
            </TBody>
          </Table>

          <div className="mt-5 grid gap-2 text-sm sm:grid-cols-3">
            <p>
              <span className="text-muted-foreground">Total marks:</span>{" "}
              {view.row.overall.totalMarks}
            </p>
            <p>
              <span className="text-muted-foreground">GPA:</span>{" "}
              <span className="font-semibold">{view.row.overall.gpa.toFixed(2)}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Merit position:</span>{" "}
              {view.row.position || "—"}
            </p>
            <p className="sm:col-span-3">
              <span className="text-muted-foreground">Result:</span>{" "}
              <span
                className={
                  view.row.overall.status === "PASS"
                    ? "font-semibold text-emerald-700"
                    : "font-semibold text-rose-700"
                }
              >
                {view.row.overall.status}
              </span>
            </p>
          </div>

          <div className="no-print mt-6">
            <PrintButton label="Print marksheet" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
