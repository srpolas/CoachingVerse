import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveCommitteeMember } from "@/server/actions/people";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { toDateInputValue } from "@/lib/utils";

export default async function EditCommitteePage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const member = await prisma.committeeMember.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
  });
  if (!member) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${member.name}`} />
      <RecordForm
        action={saveCommitteeMember}
        cancelHref="/committee"
        submitLabel="Save member"
        hidden={{ id: member.id }}
        fields={[
          { name: "code", label: "Member code", defaultValue: member.code },
          { name: "name", label: "Full name", required: true, defaultValue: member.name },
          { name: "designation", label: "Designation", defaultValue: member.designation ?? "" },
          { name: "mobile", label: "Mobile", defaultValue: member.mobile ?? "" },
          { name: "email", label: "Email", type: "email", defaultValue: member.email ?? "" },
          {
            name: "endDate",
            label: "End date",
            type: "date",
            defaultValue: member.endDate ? toDateInputValue(member.endDate) : "",
          },
          { name: "photo", label: "Replace photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: member.status },
        ]}
      />
    </div>
  );
}
