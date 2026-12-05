import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveExam } from "@/server/actions/exams";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const slug = (await params).project;
  const { category = "MAIN" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={category === "MODEL_TEST" ? "New model test" : "New exam"}
        description="Create the exam shell, then add subjects and components."
      />
      <RecordForm
        action={saveExam}
        cancelHref={`/exams?category=${category}`}
        submitLabel="Create exam"
        fields={[
          { name: "name", label: "Exam name", required: true, placeholder: "Half-Yearly Examination 2026" },
          { name: "code", label: "Exam code", placeholder: "Auto-generated if blank" },
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          {
            name: "category",
            label: "Category",
            type: "select",
            defaultValue: category === "MODEL_TEST" ? "MODEL_TEST" : "MAIN",
            options: [
              { value: "MAIN", label: "Main exam" },
              { value: "MODEL_TEST", label: "Model test" },
            ],
          },
          { name: "startDate", label: "Start date", type: "date" },
          { name: "endDate", label: "End date", type: "date" },
        ]}
      />
    </div>
  );
}
