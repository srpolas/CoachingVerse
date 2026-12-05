import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveFeePackage } from "@/server/actions/fees";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewFeePackagePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Add fee package" />
      <RecordForm
        action={saveFeePackage}
        cancelHref="/fees/packages"
        submitLabel="Create package"
        fields={[
          { name: "name", label: "Package name", required: true, placeholder: "Monthly Fee" },
          {
            name: "classId",
            label: "Class",
            type: "select",
            options: [
              { value: "", label: "All classes" },
              ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
            ],
          },
          {
            name: "amount",
            label: "Amount",
            type: "number",
            step: "0.01",
            required: true,
            defaultValue: 0,
          },
          { name: "isActive", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
