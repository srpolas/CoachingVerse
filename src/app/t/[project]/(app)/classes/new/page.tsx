import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveClass } from "@/server/actions/academic";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { classFormFields } from "@/lib/academic-forms";

export const metadata = { title: "New class" };

export default async function NewClassPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classCount = await prisma.class.count({
    where: { projectId: project.id, deletedAt: null },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add class"
        description="Classes group sections, subjects and students."
      />
      <RecordForm
        action={saveClass}
        cancelHref="/classes"
        submitLabel="Create class"
        fields={classFormFields({
          name: "",
          classType: "NOT_ASSIGN",
          numericalOrder: classCount + 1,
          autoAttendance: false,
          idCardFileName: null,
          status: true,
        })}
      />
    </div>
  );
}
