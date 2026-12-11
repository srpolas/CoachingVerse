import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveModelTest } from "@/server/actions/exams";

export const metadata = { title: "New model test" };

export default async function NewModelTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="New model test"
        description="Create the test, then choose the students who sit it and add its subjects."
      />
      <RecordForm
        action={saveModelTest}
        cancelHref="/model-tests"
        submitLabel="Create model test"
        hidden={{ category: "MODEL_TEST" }}
        fields={[
          {
            name: "name",
            label: "Test name",
            required: true,
            placeholder: "Model Test 1",
          },
          {
            name: "code",
            label: "Test code",
            placeholder: "Auto-generated if blank",
          },
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
            defaultValue: classId,
          },
          { name: "startDate", label: "Start date", type: "date" },
          { name: "endDate", label: "End date", type: "date" },
          { name: "closeDate", label: "Mark entry deadline", type: "date" },
          {
            name: "resultSheetName",
            label: "Name on transcripts",
            placeholder: "Leave blank to use the test name",
            fullWidth: true,
          },
        ]}
      />
    </div>
  );
}
