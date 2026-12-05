import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { findStudentResult, getExamResults } from "@/lib/results";

export default async function MarksheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string; studentId: string }>;
  searchParams: Promise<{ examId?: string }>;
}) {
  const { project: slug, studentId } = await params;
  const { examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  if (!examId) {
    return (
      <div className="space-y-4">
        <PageHeader title="Marksheet" description="Open this page from a results table." />
        <Link href="/results">
          <Button variant="outline">Go to results</Button>
        </Link>
      </div>
    );
  }

  const [results, settings] = await Promise.all([
    getExamResults(project.id, examId),
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
  ]);
  if (!results) notFound();
  const row = findStudentResult(results, studentId);
  if (!row) notFound();

  const cellMap = new Map(row.cells.map((cell) => [cell.subjectId, cell]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Marksheet — ${row.name}`}
        description={`${results.exam.name} · ${results.exam.className}`}
        actions={
          <>
            <PrintButton label="Print marksheet" />
            <Link href={`/results?examId=${results.exam.id}`}>
              <Button variant="outline">Back to results</Button>
            </Link>
          </>
        }
      />

      <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-8 text-slate-900 shadow-sm print:border-0 print:shadow-none">
        <div className="border-b-2 border-slate-800 pb-4 text-center">
          <h2 className="text-2xl font-bold">
            {settings?.orgName ?? project.name}
          </h2>
          <p className="text-sm">{settings?.address ?? ""}</p>
          <p className="text-sm">
            {settings?.eiin ? `EIIN: ${settings.eiin} · ` : ""}
            {settings?.phone ?? ""}
          </p>
          <p className="mt-3 text-lg font-semibold uppercase tracking-wide">
            Academic Transcript
          </p>
          <p className="text-sm">
            {results.exam.name} ({results.exam.code})
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <p>
            <span className="text-slate-500">Student:</span> {row.name}
          </p>
          <p>
            <span className="text-slate-500">Class:</span> {results.exam.className}
          </p>
          <p>
            <span className="text-slate-500">Student ID:</span> {row.code}
          </p>
          <p>
            <span className="text-slate-500">Roll:</span> {row.roll}
          </p>
          <p>
            <span className="text-slate-500">Section:</span> {row.houseName}
          </p>
          <p>
            <span className="text-slate-500">Group:</span> {row.group.replace("_", " ")}
          </p>
        </div>

        <table className="mt-6 w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-2 py-1.5 text-left">Subject</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center">Full</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center">Obtained</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center">Grade</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center">GP</th>
            </tr>
          </thead>
          <tbody>
            {results.subjects.map((subject) => {
              const cell = cellMap.get(subject.subjectId);
              return (
                <tr key={subject.subjectId}>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {subject.name}
                    {cell?.type === "FOURTH" ? " *" : ""}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">
                    {subject.fullMark}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">
                    {cell ? cell.totalMark : "—"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">
                    {cell?.grade ?? "—"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">
                    {cell ? cell.gradePoint.toFixed(2) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm">
          <p>
            <strong>Total marks:</strong> {row.overall.totalMarks}
          </p>
          <p>
            <strong>GPA:</strong> {row.overall.gpa.toFixed(2)}
          </p>
          <p>
            <strong>Position:</strong> {row.position || "—"}
          </p>
          <Badge tone={row.overall.status === "PASS" ? "success" : "danger"}>
            {row.overall.status}
          </Badge>
        </div>

        <p className="mt-2 text-xs text-slate-500">
          * Fourth subject: bonus marks above 40 and grade points above 2.00 are
          added; it is excluded from the GPA divisor.
        </p>

        <div className="mt-14 flex justify-between text-sm">
          <p className="border-t border-slate-400 pt-1">Class Teacher</p>
          <p className="border-t border-slate-400 pt-1">
            {settings?.principalName ?? "Principal"}
          </p>
        </div>
      </div>
    </div>
  );
}
