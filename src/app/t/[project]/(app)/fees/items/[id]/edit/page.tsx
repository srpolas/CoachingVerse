import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveFeeItem } from "@/server/actions/fees";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export default async function EditFeeItemPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);
  const item = await prisma.feeItem.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
  });
  if (!item) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${item.name}`} />
      <RecordForm
        action={saveFeeItem}
        cancelHref="/fees/items"
        submitLabel="Save fee item"
        hidden={{ id: item.id }}
        fields={[
          { name: "name", label: "Item name", required: true, defaultValue: item.name },
          {
            name: "defaultAmount",
            label: "Default amount",
            type: "number",
            step: "0.01",
            required: true,
            defaultValue: money(item.defaultAmount),
          },
          { name: "category", label: "Category", defaultValue: item.category ?? "" },
          { name: "order", label: "Order", type: "number", defaultValue: item.order },
          { name: "isActive", label: "Active", type: "checkbox", defaultValue: item.isActive },
        ]}
      />
    </div>
  );
}
