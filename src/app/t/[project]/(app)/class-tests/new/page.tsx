import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveClassTest } from "@/server/actions/exams";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewClassTestPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, subjects, houses, mainExams] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
    }),
    prisma.exam.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="New class test"
        description="Class tests are entered as a single mark out of the full mark."
      />
      <RecordForm
        action={saveClassTest}
        cancelHref="/class-tests"
        submitLabel="Create class test"
        fields={[
          { name: "testName", label: "Test name", required: true, placeholder: "CT-1" },
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          {
            name: "houseId",
            label: "Section (optional)",
            type: "select",
            options: [
              { value: "", label: "All sections" },
              ...houses.map((house) => ({
                value: house.id,
                label: `${house.class.name} — ${house.name}`,
              })),
            ],
          },
          {
            name: "subjectId",
            label: "Subject",
            type: "select",
            required: true,
            options: subjects.map((subject) => ({
              value: subject.id,
              label: `${subject.class.name} — ${subject.name}`,
            })),
          },
          {
            name: "mainExamId",
            label: "Feed into main exam",
            type: "select",
            options: [
              { value: "", label: "Not linked" },
              ...mainExams.map((exam) => ({
                value: exam.id,
                label: exam.name,
              })),
            ],
          },
          { name: "testDate", label: "Test date", type: "date" },
          { name: "fullMark", label: "Full mark", type: "number", defaultValue: 20 },
          { name: "passMark", label: "Pass mark", type: "number", defaultValue: 8 },
        ]}
      />
    </div>
  );
}
