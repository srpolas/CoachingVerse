import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { Transcript } from "@/components/print/transcript";
import { findStudentResult, getExamResults } from "@/lib/results";
import { reportOrg, transcriptQr } from "@/lib/report-data";

/**
 * The printable marksheet of one student in one exam, with the print button.
 * Returns nothing when the exam or the student's result does not exist.
 */
export async function MarksheetCard({
  projectId,
  examId,
  studentId,
  printLabel = "Print marksheet",
  note,
}: {
  projectId: string;
  examId: string;
  studentId: string;
  printLabel?: string;
  note?: string | null;
}) {
  const [results, org] = await Promise.all([
    getExamResults(projectId, examId),
    reportOrg(projectId),
  ]);
  if (!results) return null;
  const row = findStudentResult(results, studentId);
  if (!row) return null;
  const qrUrl = await transcriptQr(results, row);

  return (
    <div className="space-y-4">
      <PageSetup size="A4 portrait" margin="8mm" />
      <div className="no-print flex justify-end">
        <PrintButton label={printLabel} />
      </div>
      <Transcript results={results} row={row} org={org} qrUrl={qrUrl} note={note} />
    </div>
  );
}
