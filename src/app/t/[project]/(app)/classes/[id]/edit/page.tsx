import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveClass } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function EditClassPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const cls = await prisma.class.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
  });
  if (!cls) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${cls.name}`} />
      <RecordForm
        action={saveClass}
        cancelHref="/classes"
        submitLabel="Save class"
        hidden={{ id: cls.id }}
        fields={[
          {
            name: "name",
            label: "Class name",
            required: true,
            defaultValue: cls.name,
          },
          {
            name: "numericalOrder",
            label: "Numerical order",
            type: "number",
            defaultValue: cls.numericalOrder,
          },
          {
            name: "status",
            label: "Active",
            type: "checkbox",
            defaultValue: cls.status,
          },
        ]}
      />
    </div>
  );
}
