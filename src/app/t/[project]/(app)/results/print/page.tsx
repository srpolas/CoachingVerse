import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AutoPrint } from "@/components/print/auto-print";
import { Transcript } from "@/components/print/transcript";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { loadReport, reportOrg, transcriptQr } from "@/lib/report-data";

export const metadata = { title: "Print marksheets" };

/**
 * Every marksheet of an exam (or of one section or group of it), one per
 * page, for printing in one go.
 */
export default async function PrintMarksheetsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string; houseId?: string; group?: string }>;
}) {
  const slug = (await params).project;
  const query = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [results, org] = await Promise.all([
    loadReport(project.id, query),
    reportOrg(project.id),
  ]);
  const rows = [...(results?.rows ?? [])].sort((a, b) => a.roll - b.roll);
  const sheets = await Promise.all(
    rows.map(async (row) => ({ row, qrUrl: await transcriptQr(results!, row) })),
  );

  return (
    <div>
      <PageSetup size="A4 portrait" margin="8mm" />
      <AutoPrint />
      <div className="no-print space-y-4">
        <PageHeader
          title="Print marksheets"
          description={
            results
              ? `${sheets.length} marksheet${sheets.length === 1 ? "" : "s"} · ${results.exam.sheetName} · ${results.exam.className}`
              : ""
          }
          actions={
            <>
              <PrintButton label="Print all" />
              <Link href={`/results${query.examId ? `?examId=${query.examId}` : ""}`}>
                <Button variant="outline">Back to tabulation</Button>
              </Link>
            </>
          }
        />
      </div>
      {!results || sheets.length === 0 ? (
        <EmptyState
          title="Nothing to print"
          description="Choose an exam with at least one student."
        />
      ) : (
        sheets.map(({ row, qrUrl }) => (
          <div key={row.id} className="page-break">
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
        ))
      )}
    </div>
  );
}
