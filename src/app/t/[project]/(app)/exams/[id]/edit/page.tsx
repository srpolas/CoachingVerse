import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { ConnectedExamsEditor } from "@/components/exams/connected-exams-editor";
import { examFormFields } from "@/lib/exam-forms";
import { saveExam } from "@/server/actions/exams";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { toDateInputValue } from "@/lib/utils";

export default async function EditExamPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: { select: { name: true } },
      _count: { select: { subjects: true, marks: true } },
    },
  });
  if (!exam) notFound();

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
  });
  // Only other main exams of the class can be added into a combined result.
  const connectable = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      classId: exam.classId,
      deletedAt: null,
      category: "MAIN",
      isCombined: false,
      id: { not: exam.id },
    },
    include: { class: { select: { name: true } } },
    orderBy: { startDate: "desc" },
  });
  const connectedInitial = Array.isArray(exam.connectedExamIds)
    ? (exam.connectedExamIds as Array<{ examId?: string; weight?: number }>)
        .map((item) => ({
          examId: String(item.examId ?? ""),
          weight: Number(item.weight),
        }))
        .filter((item) => item.examId && exam.id !== item.examId)
    : [];
  // Subjects and marks belong to one class, so the class is fixed once either
  // exists.
  const fixedClass = exam._count.subjects > 0 || exam._count.marks > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${exam.name}`}
        description={`${exam.code} · ${exam.class.name}`}
      />
      <RecordForm
        action={saveExam}
        cancelHref={`/exams/${exam.id}`}
        submitLabel="Save exam"
        hidden={{
          id: exam.id,
          ...(fixedClass ? { classId: exam.classId } : {}),
        }}
        intro={
          fixedClass ? (
            <p className="text-sm text-muted-foreground">
              Class: {exam.class.name}. The class is fixed because this exam
              already has subjects.
            </p>
          ) : null
        }
        fields={examFormFields(classes, {
          fixedClass,
          initial: {
            name: exam.name,
            code: exam.code,
            classId: exam.classId,
            category: exam.category,
            startDate: toDateInputValue(exam.startDate),
            endDate: toDateInputValue(exam.endDate),
            closeDate: toDateInputValue(exam.closeDate),
            resultSheetName: exam.resultSheetName,
            isVisible: exam.isVisible,
            isCombined: exam.isCombined,
          },
        })}
        footer={
          exam.category === "MODEL_TEST" ? undefined : (
            <div id="combined">
              <ConnectedExamsEditor
                exams={connectable.map((item) => ({
                  id: item.id,
                  label: item.resultSheetName || item.name,
                  className: item.class.name,
                }))}
                initial={connectedInitial}
              />
            </div>
          )
        }
      />
    </div>
  );
}
