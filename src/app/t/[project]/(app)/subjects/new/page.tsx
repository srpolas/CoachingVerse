import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveSubject } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewSubjectPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, subjects] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add subject"
        description="Default CQ/MCQ components are created; adjust them on the subject page."
      />
      <RecordForm
        action={saveSubject}
        cancelHref="/subjects"
        submitLabel="Create subject"
        fields={[
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          { name: "name", label: "Subject name", required: true },
          { name: "code", label: "Subject code", placeholder: "Optional" },
          {
            name: "group",
            label: "Group",
            type: "select",
            defaultValue: "COMMON",
            options: [
              { value: "COMMON", label: "Common" },
              { value: "SCIENCE", label: "Science" },
              { value: "HUMANITIES", label: "Humanities" },
              { value: "BUSINESS_STUDIES", label: "Business studies" },
            ],
          },
          {
            name: "bindSubjectId",
            label: "Bound subject (combined paper)",
            type: "select",
            options: [
              { value: "", label: "None" },
              ...subjects.map((subject) => ({
                value: subject.id,
                label: `${subject.class.name} — ${subject.name}`,
              })),
            ],
            hint: "Two papers can be bound so they count as one GPA subject.",
          },
          {
            name: "improveAmount",
            label: "Improvement fee",
            type: "number",
            step: "0.01",
            defaultValue: 0,
          },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
