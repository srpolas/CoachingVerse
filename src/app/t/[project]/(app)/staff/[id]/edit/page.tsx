import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveStaff } from "@/server/actions/people";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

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
        fields={[
          { name: "code", label: "Staff code", defaultValue: member.code },
          { name: "name", label: "Full name", required: true, defaultValue: member.name },
          { name: "designation", label: "Designation", defaultValue: member.designation ?? "" },
          { name: "mobile", label: "Mobile", defaultValue: member.mobile ?? "" },
          { name: "email", label: "Email", type: "email", defaultValue: member.email ?? "" },
          {
            name: "joinDate",
            label: "Join date",
            type: "date",
            defaultValue: member.joinDate ? member.joinDate.toISOString().slice(0, 10) : "",
          },
          { name: "numericalOrder", label: "Order", type: "number", defaultValue: member.numericalOrder },
          { name: "address", label: "Address", type: "textarea", fullWidth: true, defaultValue: member.address ?? "" },
          { name: "photo", label: "Replace photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: member.status },
        ]}
      />
    </div>
  );
}
