import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Settings2 } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ReportFilters } from "@/components/results/report-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { documentFilters, documentQuery, loadExamDocuments } from "@/lib/exam-documents";
import { filterStudents, studentRoom } from "@/lib/exam-sheets";
import { reportOptions } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";
import { formatDateTime } from "@/lib/utils";
import { openAdmitCardPrint } from "@/server/actions/exam-documents";

export const metadata = { title: "Admit cards" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  group?: string;
  gender?: string;
  religion?: string;
};

export default async function AdmitCardsPage({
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
  // An exam of another institution must not open.
  if (examId && !data) notFound();

  const filters = { houseId, group, gender, religion };
  const students = data
    ? filterStudents(
        data.students,
        documentFilters(filters),
      )
    : [];
  const cards = data
    ? await prisma.admitCard.findMany({
        where: { projectId: project.id, examId: data.exam.id },
        select: { studentId: true, cardNumber: true, printed: true, printedAt: true },
      })
    : [];
  const printed = new Map(cards.map((card) => [card.studentId, card]));
  const printQuery = documentQuery({ examId: data?.exam.id ?? "", ...filters });
  const tokensQuery = documentQuery({ ...filters });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admit cards"
        description="Print every student's admit card, with their photo, exam dates, room and a code to verify it."
        actions={
          students.length > 0 ? (
            <>
              <Link href={`/admit-cards/tokens?${tokensQuery}`}>
                <Button variant="outline">Seat tokens</Button>
              </Link>
              <Link href="/settings#admit-cards">
                <Button variant="outline">
                  <Settings2 className="h-4 w-4" /> Card settings
                </Button>
              </Link>
              <PrintCardsForm examId={data!.exam.id} filters={filters} layout="2in1">
                <Printer className="h-4 w-4" /> Print 2 per page
              </PrintCardsForm>
              <PrintCardsForm examId={data!.exam.id} filters={filters} layout="1up">
                <Printer className="h-4 w-4" /> Print cards
              </PrintCardsForm>
            </>
          ) : undefined
        }
      />
      <div className="no-print space-y-3">
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId, group }}
          submitLabel="Show students"
        >
          <DocumentFilterControls value={{ gender, religion }} />
        </ReportFilters>
        {data ? (
          <p className="text-sm text-muted-foreground">
            {students.length} student{students.length === 1 ? "" : "s"} · exam dates and
            rooms come from the routines page. Printing marks each card as
            printed.{" "}
            <Link href={`/routines/print?examId=${data.exam.id}`} className="text-primary hover:underline">
              Print the routine
            </Link>
          </p>
        ) : null}
      </div>

      {data ? (
        students.length === 0 ? (
          <EmptyState
            title="No students found"
            description="No active student matches the chosen exam and filters."
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Roll</TH>
                <TH>Student</TH>
                <TH>Student ID</TH>
                <TH>Section</TH>
                <TH>Group</TH>
                <TH>Room</TH>
                <TH>Card number</TH>
                <TH>Printed</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {students.map((student) => {
                const card = printed.get(student.id);
                return (
                  <TR key={student.id}>
                    <TD>{student.roll}</TD>
                    <TD className="font-medium">{student.name}</TD>
                    <TD className="text-muted-foreground">{student.code}</TD>
                    <TD>{student.houseName}</TD>
                    <TD>{groupLabel(student.group)}</TD>
                    <TD>{studentRoom(data.routines, student)}</TD>
                    <TD>
                      {card?.cardNumber ??
                        `${data.exam.code}-${String(student.roll).padStart(3, "0")}`}
                    </TD>
                    <TD>{card?.printed ? formatDateTime(card.printedAt) : "Not yet"}</TD>
                    <TD className="text-right">
                      <Link
                        href={`/admit-cards/print?${printQuery}&studentId=${student.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                        target="_blank"
                      >
                        View
                      </Link>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )
      ) : null}
    </div>
  );
}

/**
 * A button that opens the print page for the students in view. Opening from
 * the office records the cards as printed.
 */
function PrintCardsForm({
  examId,
  filters,
  layout,
  children,
}: {
  examId: string;
  filters: Record<string, string>;
  layout: "1up" | "2in1";
  children: React.ReactNode;
}) {
  return (
    <form action={openAdmitCardPrint}>
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="layout" value={layout} />
      <input type="hidden" name="auto" value="1" />
      {Object.entries(filters).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Button type="submit">{children}</Button>
    </form>
  );
}
