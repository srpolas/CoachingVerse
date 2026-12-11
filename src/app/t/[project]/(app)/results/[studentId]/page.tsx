import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { Transcript } from "@/components/print/transcript";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { findStudentResult, getExamResults } from "@/lib/results";
import { reportOrg, transcriptQr } from "@/lib/report-data";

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

  // Class-wide, so the positions on the marksheet are positions in the class.
  const [results, org] = await Promise.all([
    getExamResults(project.id, examId),
    reportOrg(project.id),
  ]);
  if (!results) notFound();
  const row = findStudentResult(results, studentId);
  if (!row) notFound();
  const qrUrl = await transcriptQr(results, row);

  return (
    <div className="space-y-6">
      <PageSetup size="A4 portrait" margin="8mm" />
      <div className="no-print">
        <PageHeader
          title={`Marksheet — ${row.name}`}
          description={`${results.exam.sheetName} · ${results.exam.className}`}
          actions={
            <>
              <PrintButton label="Print marksheet" />
              <Link href={`/results?examId=${results.exam.id}`}>
                <Button variant="outline">Back to tabulation</Button>
              </Link>
            </>
          }
        />
      </div>
      <Transcript
        results={results}
        row={row}
        org={org}
        qrUrl={qrUrl}
        note={
          row.incomplete
            ? "Marks are still being entered, so this result is not final."
            : null
        }
      />
    </div>
  );
}
