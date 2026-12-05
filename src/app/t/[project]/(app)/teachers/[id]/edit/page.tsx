import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveTeacher } from "@/server/actions/people";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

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
        fields={[
          { name: "code", label: "Teacher code", defaultValue: teacher.code },
          { name: "name", label: "Full name", required: true, defaultValue: teacher.name },
          { name: "designation", label: "Designation", defaultValue: teacher.designation ?? "" },
          { name: "mobile", label: "Mobile", defaultValue: teacher.mobile ?? "" },
          { name: "email", label: "Email", type: "email", defaultValue: teacher.email ?? "" },
          {
            name: "joinDate",
            label: "Join date",
            type: "date",
            defaultValue: teacher.joinDate ? teacher.joinDate.toISOString().slice(0, 10) : "",
          },
          { name: "punchCode", label: "Punch code", defaultValue: teacher.punchCode ?? "" },
          { name: "numericalOrder", label: "Order", type: "number", defaultValue: teacher.numericalOrder },
          { name: "address", label: "Address", type: "textarea", fullWidth: true, defaultValue: teacher.address ?? "" },
          { name: "photo", label: "Replace photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: teacher.status },
        ]}
      />
    </div>
  );
}
