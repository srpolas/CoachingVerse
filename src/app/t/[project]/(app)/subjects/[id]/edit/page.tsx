import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveSubject } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export default async function EditSubjectPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [subject, classes, subjects] = await Promise.all([
    prisma.subject.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null, id: { not: id } },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!subject) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${subject.name}`} />
      <RecordForm
        action={saveSubject}
        cancelHref={`/subjects/${subject.id}`}
        submitLabel="Save subject"
        hidden={{ id: subject.id }}
        fields={[
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            defaultValue: subject.classId,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          {
            name: "name",
            label: "Subject name",
            required: true,
            defaultValue: subject.name,
          },
          {
            name: "code",
            label: "Subject code",
            defaultValue: subject.code ?? "",
          },
          {
            name: "group",
            label: "Group",
            type: "select",
            defaultValue: subject.group,
            options: [
              { value: "COMMON", label: "Common" },
              { value: "SCIENCE", label: "Science" },
              { value: "HUMANITIES", label: "Humanities" },
              { value: "BUSINESS_STUDIES", label: "Business studies" },
            ],
          },
          {
            name: "bindSubjectId",
            label: "Bound subject",
            type: "select",
            defaultValue: subject.bindSubjectId ?? "",
            options: [
              { value: "", label: "None" },
              ...subjects.map((option) => ({
                value: option.id,
                label: `${option.class.name} — ${option.name}`,
              })),
            ],
          },
          {
            name: "improveAmount",
            label: "Improvement fee",
            type: "number",
            step: "0.01",
            defaultValue: money(subject.improveAmount),
          },
          {
            name: "status",
            label: "Active",
            type: "checkbox",
            defaultValue: subject.status,
          },
        ]}
      />
    </div>
  );
}
