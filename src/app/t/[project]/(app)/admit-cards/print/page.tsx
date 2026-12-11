import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { AdmitCardPages } from "@/components/print/admit-card-pages";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  documentFilters,
  documentQuery,
  loadExamDocuments,
} from "@/lib/exam-documents";
import { filterStudents } from "@/lib/exam-sheets";
import { buildAdmitCards } from "@/lib/admit-cards";

export const metadata = { title: "Print admit cards" };

type Query = {
  examId?: string;
  houseId?: string;
  group?: string;
  gender?: string;
  religion?: string;
  /** One student only, opened from the list. */
  studentId?: string;
  layout?: string;
  auto?: string;
};

export default async function AdmitCardPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    examId = "",
    houseId = "",
    group = "",
    gender = "",
    religion = "",
    studentId = "",
    layout = "1up",
    auto = "",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  if (!data) notFound();

  const filters = { houseId, group, gender, religion };
  const students = filterStudents(
    data.students,
    documentFilters(filters),
  ).filter((student) => !studentId || student.id === studentId);
  const rows = await prisma.admitCard.findMany({
    where: { projectId: project.id, examId: data.exam.id },
    select: { studentId: true, cardNumber: true },
  });
  const { settings, cards } = await buildAdmitCards(
    project.id,
    slug,
    data,
    students,
    rows,
  );
  const backQuery = documentQuery({ ...filters, studentId });

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Print admit cards"
          description={`${cards.length} card${cards.length === 1 ? "" : "s"} · ${data.exam.sheetName} · ${data.exam.className}`}
          actions={
            <>
              <Link href={`/admit-cards?examId=${data.exam.id}&${backQuery}`}>
                <Button variant="outline">Back to admit cards</Button>
              </Link>
              <PrintButton label="Print" />
            </>
          }
        />
      </div>
      {cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">No student matches these filters.</p>
      ) : (
        <AdmitCardPages
          cards={cards}
          settings={settings}
          twoInOne={layout === "2in1"}
          autoPrint={auto === "1"}
        />
      )}
    </div>
  );
}
