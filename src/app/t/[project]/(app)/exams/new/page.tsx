import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { examFormFields } from "@/lib/exam-forms";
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
        fields={examFormFields(classes, {
          category: category === "MODEL_TEST" ? "MODEL_TEST" : "MAIN",
        })}
      />
    </div>
  );
}
