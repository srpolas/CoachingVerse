import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { MarksheetCard } from "@/components/print/marksheet-card";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { findStudentResult, getExamResults } from "@/lib/results";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Results" };
export const dynamic = "force-dynamic";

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
      mainResultPublished: true,
    },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  let studentId = "";
  let error = "";

  if (examId && code.trim()) {
    const exam = exams.find((row) => row.id === examId);
    if (!exam) {
      error = "That exam's result is not published.";
    } else {
      const student = await prisma.student.findFirst({
        where: { projectId: project.id, code: code.trim(), deletedAt: null },
        select: { id: true, classId: true },
      });
      if (!student || student.classId !== exam.classId) {
        error = "No student with that code in this exam's class.";
      } else {
        const data = await getExamResults(project.id, exam.id);
        const found = data ? findStudentResult(data, student.id) : undefined;
        if (!found || found.incomplete) {
          error = "Result is not available yet.";
        } else {
          studentId = student.id;
        }
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Exam results"
          description="Published results — choose the exam and enter your student code."
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Exam
            <Select name="examId" defaultValue={examId} className="w-72">
              <option value="">Select an exam</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.class.name} — {exam.resultSheetName || exam.name}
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
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        {exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No results have been published yet.
          </p>
        ) : null}
      </div>

      {studentId ? (
        <>
          <MarksheetCard
            projectId={project.id}
            examId={examId}
            studentId={studentId}
            note={`Result published on ${formatDate(new Date())}.`}
          />
          <p className="no-print text-center text-xs text-muted-foreground">
            Need your admit card?{" "}
            <Link href="/portal/admit-card" className="text-primary hover:underline">
              Download it here
            </Link>
            .
          </p>
        </>
      ) : null}
    </div>
  );
}
