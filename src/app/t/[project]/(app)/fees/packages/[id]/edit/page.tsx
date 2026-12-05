import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveFeePackage } from "@/server/actions/fees";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export default async function EditFeePackagePage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [pkg, classes] = await Promise.all([
    prisma.feePackage.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
  ]);
  if (!pkg) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${pkg.name}`} />
      <RecordForm
        action={saveFeePackage}
        cancelHref="/fees/packages"
        submitLabel="Save package"
        hidden={{ id: pkg.id }}
        fields={[
          { name: "name", label: "Package name", required: true, defaultValue: pkg.name },
          {
            name: "classId",
            label: "Class",
            type: "select",
            defaultValue: pkg.classId ?? "",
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
            defaultValue: money(pkg.amount),
          },
          { name: "isActive", label: "Active", type: "checkbox", defaultValue: pkg.isActive },
        ]}
      />
    </div>
  );
}
