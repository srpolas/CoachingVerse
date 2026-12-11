import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { cloneFeePackage } from "@/server/actions/fees-bulk";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Copy a fee package" };

export default async function CloneFeePackagePage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const source = await prisma.feePackage.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: { class: { select: { name: true } }, items: { select: { id: true } } },
  });
  if (!source) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Copy a fee package"
        description={`Copies “${source.name}” (${formatCurrency(money(source.amount))}, ${source.items.length} item(s)) under a new name.`}
      />
      <RecordForm
        action={cloneFeePackage}
        cancelHref="/fees/packages"
        submitLabel="Create the copy"
        fields={
          [
            {
              name: "sourceId",
              label: "Package to copy",
              type: "select" as const,
              required: true,
              options: [
                {
                  value: source.id,
                  label: `${source.name}${source.class ? ` · ${source.class.name}` : ""}`,
                },
              ],
              defaultValue: source.id,
            },
            {
              name: "name",
              label: "Name of the copy",
              required: true,
              defaultValue: `${source.name} (copy)`,
            },
          ]
        }
      />
    </div>
  );
}
