import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveHouse } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { houseFormFields } from "@/lib/academic-forms";

export const metadata = { title: "New section" };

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
      <PageHeader
        title="Add section"
        description="Sections belong to a class and hold students."
      />
      <RecordForm
        action={saveHouse}
        cancelHref="/houses"
        submitLabel="Create section"
        fields={houseFormFields(
          {
            classId: classes[0]?.id ?? "",
            code: null,
            name: "",
            nickName: null,
            teacherId: null,
            shift: "DAY",
            order: 1,
            status: true,
          },
          { classes, teachers, generateCode: true },
        )}
      />
    </div>
  );
}
