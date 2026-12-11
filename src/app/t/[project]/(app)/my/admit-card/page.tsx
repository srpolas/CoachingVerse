import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { StudentAdmitCardList } from "@/components/print/admit-card-pages";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent } from "@/lib/portal";
import { admitDownloadBlockReason } from "@/lib/exam-documents";
import { studentAdmitCards } from "@/lib/admit-cards";

export const metadata = { title: "My admit card" };
export const dynamic = "force-dynamic";

export default async function PortalAdmitCardPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT"]);

  const student = await loadPortalStudent(session);
  if (!student) {
    return (
      <div className="space-y-4">
        <PageHeader title="My admit card" />
        <p className="text-sm text-muted-foreground">
          No student profile is linked to this account. Please contact the office.
        </p>
      </div>
    );
  }

  // Students download their own card only when the office allows it and the
  // account is active and clear of dues.
  const reason = await admitDownloadBlockReason(project.id, student);
  const cards = reason
    ? null
    : await studentAdmitCards(project.id, project.slug, student.id, student.classId);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="My admit card"
          description="Your admit cards. Bring a printed copy with you; the code on it lets an invigilator verify it."
          actions={
            cards && cards.exams.length > 0 ? (
              <PrintButton label="Print admit card" />
            ) : undefined
          }
        />
        {reason ? (
          <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{reason}</p>
        ) : null}
      </div>

      {cards ? (
        cards.exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">No exams have an admit card yet.</p>
        ) : (
          <StudentAdmitCardList cards={cards} />
        )
      ) : null}
    </div>
  );
}
