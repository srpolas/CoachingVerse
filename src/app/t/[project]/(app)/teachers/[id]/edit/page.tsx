import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveTeacher } from "@/server/actions/people";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { teacherFields } from "@/lib/people-forms";

export default async function EditTeacherPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const teacher = await prisma.teacher.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
  });
  if (!teacher) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${teacher.name}`} />
      <RecordForm
        action={saveTeacher}
        cancelHref="/teachers"
        submitLabel="Save teacher"
        hidden={{ id: teacher.id }}
        fields={teacherFields({ ...teacher })}
      />
    </div>
  );
}
