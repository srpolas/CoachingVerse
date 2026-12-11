import { notFound } from "next/navigation";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { SeatTokenGrid, type SeatToken } from "@/components/print/seat-tokens";
import { ReportFilters } from "@/components/results/report-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { documentFilters, loadExamDocuments } from "@/lib/exam-documents";
import { filterStudents, studentRoom } from "@/lib/exam-sheets";
import { reportOptions, reportOrg } from "@/lib/report-data";

export const metadata = { title: "Seat tokens" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  group?: string;
  gender?: string;
  religion?: string;
};

export default async function SeatTokensPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    classId = "",
    examId = "",
    houseId = "",
    group = "",
    gender = "",
    religion = "",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  // An exam of another institution must not print.
  if (examId && !data) notFound();

  const students = data
    ? filterStudents(data.students, documentFilters({ houseId, group, gender, religion }))
    : [];
  const org = data ? await reportOrg(project.id) : null;

  // The seat number is the roll; the room comes from the exam's allocations.
  const tokens: SeatToken[] = students.map((student) => ({
    key: student.id,
    org: org?.name || project.name,
    exam: data!.exam.sheetName,
    className: data!.exam.className,
    section: student.houseName,
    roll: student.roll,
    room: studentRoom(data!.routines, student),
    name: student.name,
    code: student.code,
  }));

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Seat tokens"
          description="Slips to hand out at the door: seat number, room and student."
          actions={
            tokens.length > 0 ? (
              <>
                <Link href={`/admit-cards?examId=${data!.exam.id}`}>
                  <Button variant="outline">Admit cards</Button>
                </Link>
                <PrintButton label="Print tokens" />
              </>
            ) : undefined
          }
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId, group }}
          submitLabel="Show tokens"
        >
          <DocumentFilterControls value={{ gender, religion }} />
        </ReportFilters>
        {data ? (
          <p className="text-sm text-muted-foreground">
            {tokens.length} token{tokens.length === 1 ? "" : "s"} for {data.exam.sheetName} ·{" "}
            {data.exam.className}. A room shows on a token only after the
            rolls are allocated on the routines page.
          </p>
        ) : null}
      </div>

      {data ? (
        tokens.length === 0 ? (
          <EmptyState
            title="No students found"
            description="No active student matches the chosen exam and filters."
          />
        ) : (
          <SeatTokenGrid tokens={tokens} />
        )
      ) : null}
    </div>
  );
}
