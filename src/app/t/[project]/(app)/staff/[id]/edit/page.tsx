import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveStaff } from "@/server/actions/people";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { staffFields } from "@/lib/people-forms";

export default async function EditStaffPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const member = await prisma.staff.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
  });
  if (!member) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${member.name}`} />
      <RecordForm
        action={saveStaff}
        cancelHref="/staff"
        submitLabel="Save staff record"
        hidden={{ id: member.id }}
        fields={staffFields({ ...member })}
      />
    </div>
  );
}
