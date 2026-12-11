import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { ConnectedExamsEditor } from "@/components/exams/connected-exams-editor";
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
  searchParams: Promise<{ category?: string; classId?: string }>;
}) {
  const slug = (await params).project;
  const { category = "MAIN", classId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const isModel = category === "MODEL_TEST";
  const [classes, exams] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.exam.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        category: "MAIN",
        isCombined: false,
        ...(classId ? { classId } : {}),
      },
      include: { class: { select: { name: true } } },
      orderBy: { startDate: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isModel ? "New model test" : "New exam"}
        description="Create the exam, then add subjects and components."
      />
      <RecordForm
        action={saveExam}
        cancelHref={`/exams?category=${category}`}
        submitLabel="Create exam"
        fields={examFormFields(classes, {
          category: isModel ? "MODEL_TEST" : "MAIN",
          initial: classId
            ? {
                name: "",
                code: "",
                classId,
                category: "MAIN",
                startDate: "",
                endDate: "",
                closeDate: "",
                resultSheetName: null,
                isVisible: true,
              }
            : undefined,
        })}
        footer={
          isModel ? undefined : (
            <div id="combined">
              <ConnectedExamsEditor
                exams={exams.map((exam) => ({
                  id: exam.id,
                  label: exam.resultSheetName || exam.name,
                  className: exam.class.name,
                }))}
              />
            </div>
          )
        }
      />
    </div>
  );
}
