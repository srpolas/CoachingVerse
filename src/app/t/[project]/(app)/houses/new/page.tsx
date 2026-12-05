import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveHouse } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewHousePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, teachers] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Add section" />
      <RecordForm
        action={saveHouse}
        cancelHref="/houses"
        submitLabel="Create section"
        fields={[
          {
            name: "classId",
            label: "Class",
            type: "select",
            required: true,
            options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
          },
          { name: "code", label: "Code", required: true, placeholder: "C9-A" },
          { name: "name", label: "Section name", required: true, placeholder: "Section A" },
          {
            name: "teacherId",
            label: "Section in-charge",
            type: "select",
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
            defaultValue: "DAY",
            options: [
              { value: "MORNING", label: "Morning" },
              { value: "DAY", label: "Day" },
              { value: "EVENING", label: "Evening" },
            ],
          },
          { name: "order", label: "Order", type: "number", defaultValue: 0 },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
