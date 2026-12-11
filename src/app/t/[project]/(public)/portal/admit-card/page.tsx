import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { StudentAdmitCardList } from "@/components/print/admit-card-pages";
import { getProjectBySlug } from "@/lib/tenant";
import { lookupStudent } from "@/lib/public";
import { admitDownloadBlockReason } from "@/lib/exam-documents";
import { studentAdmitCards, type StudentAdmitCards } from "@/lib/admit-cards";

export const metadata = { title: "Admit card" };
export const dynamic = "force-dynamic";

export default async function PublicAdmitCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ code?: string; mobile?: string }>;
}) {
  const { project: slug } = await params;
  const { code = "", mobile = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  let error = "";
  let cards: StudentAdmitCards | null = null;
  const found = code.trim() && mobile.trim() ? await lookupStudent(project.id, code, mobile) : null;

  if (found && !found.ok) {
    error = found.reason;
  } else if (found?.ok) {
    const reason = await admitDownloadBlockReason(project.id, found.student);
    if (reason) {
      error = reason;
    } else {
      cards = await studentAdmitCards(
        project.id,
        project.slug,
        found.student.id,
        found.student.classId,
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Admit card"
          description="Download your admit card with your student code and a contact number on file."
          actions={
            cards && cards.exams.length > 0 ? (
              <PrintButton label="Print admit card" />
            ) : undefined
          }
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Student code
            <Input name="code" defaultValue={code} className="w-44" />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Guardian / student mobile
            <Input name="mobile" defaultValue={mobile} className="w-52" />
          </label>
          <Button type="submit">Show admit card</Button>
        </form>
        {error ? <p className="max-w-xl rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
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
