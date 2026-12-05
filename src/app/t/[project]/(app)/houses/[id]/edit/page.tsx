import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveHouse } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function EditHousePage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [house, classes, teachers] = await Promise.all([
    prisma.house.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!house) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${house.name}`} />
      <RecordForm
        action={saveHouse}
        cancelHref="/houses"
        submitLabel="Save section"
        hidden={{ id: house.id }}
        fields={[
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            defaultValue: house.classId,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          {
            name: "code",
            label: "Code",
            required: true,
            defaultValue: house.code,
          },
          {
            name: "name",
            label: "Section name",
            required: true,
            defaultValue: house.name,
          },
          {
            name: "teacherId",
            label: "Section in-charge",
            type: "select",
            defaultValue: house.teacherId ?? "",
            options: [
              { value: "", label: "Not assigned" },
              ...teachers.map((teacher) => ({
                value: teacher.id,
                label: `${teacher.name} (${teacher.code})`,
              })),
            ],
          },
          {
            name: "shift",
            label: "Shift",
            type: "select",
            defaultValue: house.shift,
            options: [
              { value: "MORNING", label: "Morning" },
              { value: "DAY", label: "Day" },
              { value: "EVENING", label: "Evening" },
            ],
          },
          {
            name: "order",
            label: "Order",
            type: "number",
            defaultValue: house.order,
          },
          {
            name: "status",
            label: "Active",
            type: "checkbox",
            defaultValue: house.status,
          },
        ]}
      />
    </div>
  );
}
