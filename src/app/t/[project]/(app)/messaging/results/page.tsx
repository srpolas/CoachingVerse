import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { sendResultMessages } from "@/server/actions/messaging";

export const metadata = { title: "Send exam results" };

export default async function MessagingResultsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [exams, templates] = await Promise.all([
    prisma.exam.findMany({
      where: { projectId: project.id, deletedAt: null, isCombined: false },
      include: { class: { select: { name: true } } },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.messageTemplate.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Send exam results"
        description="Texts each guardian the result of one exam. A student is messaged once per exam, so sending again only reaches new results."
      />
      <RecordForm
        action={sendResultMessages}
        submitLabel="Send result messages"
        fields={[
          {
            name: "examId",
            label: "Exam",
            type: "select",
            required: true,
            options: exams.map((exam) => ({
              value: exam.id,
              label: `${exam.resultSheetName || exam.name} · ${exam.class.name}`,
            })),
          },
          {
            name: "templateId",
            label: "Template (optional)",
            type: "select",
            options: [
              { value: "", label: "Built-in result text" },
              ...templates.map((template) => ({ value: template.id, label: template.name })),
            ],
          },
        ]}
        intro={
          <p className="text-sm text-muted-foreground">
            The built-in text uses tags such as{" "}
            <code className="rounded bg-muted px-1">{"{StudentName}"}</code>,{" "}
            <code className="rounded bg-muted px-1">{"{GPA}"}</code> and{" "}
            <code className="rounded bg-muted px-1">{"{Position}"}</code>; a
            template you pick can use the same tags.
          </p>
        }
      />
    </div>
  );
}
