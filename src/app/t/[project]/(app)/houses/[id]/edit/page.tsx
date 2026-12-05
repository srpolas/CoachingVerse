import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveHouse } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { houseFormFields } from "@/lib/academic-forms";

export const metadata = { title: "Edit section" };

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
        fields={houseFormFields(
          {
            classId: house.classId,
            code: house.code,
            name: house.name,
            nickName: house.nickName,
            teacherId: house.teacherId,
            shift: house.shift,
            order: house.order,
            status: house.status,
          },
          { classes, teachers },
        )}
      />
    </div>
  );
}
