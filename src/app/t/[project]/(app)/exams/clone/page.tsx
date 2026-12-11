import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { cloneExam } from "@/server/actions/exam-tools";

export const metadata = { title: "Clone an exam" };

export default async function CloneExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ sourceExamId?: string; category?: string }>;
}) {
  const { project: slug } = await params;
  const { sourceExamId = "", category = "MAIN" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const sources = await prisma.exam.findMany({
    where: { projectId: project.id, deletedAt: null, isCombined: false },
    include: {
      class: { select: { name: true } },
      _count: { select: { subjects: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const source = sources.find((exam) => exam.id === sourceExamId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clone an exam"
        description="Copies the subjects, their mark distribution and teachers into a new exam. Dates, subject routines and class tests can be copied too."
      />
      <RecordForm
        action={cloneExam}
        cancelHref="/exams"
        submitLabel="Create the copy"
        hidden={{ category }}
        fields={[
          {
            name: "sourceExamId",
            label: "Exam to copy",
            type: "select",
            required: true,
            options: sources.map((exam) => ({
              value: exam.id,
              label: `${exam.name} · ${exam.class.name}${
                exam._count.subjects > 0 ? ` · ${exam._count.subjects} subject(s)` : ""
              }`,
            })),
            defaultValue: sourceExamId,
          },
          {
            name: "name",
            label: "Name of the copy",
            required: true,
            placeholder: "First Terminal Examination 2026",
            defaultValue: source ? `${source.name} (copy)` : "",
          },
          {
            name: "code",
            label: "Code of the copy",
            placeholder: "Auto-generated if blank",
          },
          {
            name: "startDate",
            label: "Start date",
            type: "date",
            hint: source?.startDate ? "Left blank, the source exam's date is kept." : undefined,
          },
          {
            name: "endDate",
            label: "End date",
            type: "date",
            hint: source?.endDate ? "Left blank, the source exam's date is kept." : undefined,
          },
          { name: "closeDate", label: "Mark entry deadline", type: "date" },
          {
            name: "resultSheetName",
            label: "Name on transcripts",
            placeholder: "Leave blank to copy the source's name",
            fullWidth: true,
          },
          {
            name: "copyRoutines",
            label: "Copy the subject dates and rooms",
            type: "checkbox",
          },
          {
            name: "copyClassTests",
            label: "Copy the class tests linked to the exam",
            type: "checkbox",
          },
        ]}
        intro={
          <p className="text-sm text-muted-foreground">
            Marks are never copied. The copy starts empty, ready for its own
            entries.
          </p>
        }
      />
    </div>
  );
}
