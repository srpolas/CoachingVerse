import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteFeeItem } from "@/server/actions/fees";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Fee items" };

export default async function FeeItemsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const items = await prisma.feeItem.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee items"
        description="Reusable fee catalogue used to build monthly packages."
        actions={
          <Link href="/fees/items/new">
            <Button>
              <Plus className="h-4 w-4" /> Add fee item
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Item</TH>
            <TH>Category</TH>
            <TH>Default amount</TH>
            <TH>Order</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {items.length === 0 ? (
            <EmptyRow colSpan={6} message="No fee items yet." />
          ) : (
            items.map((item) => (
              <TR key={item.id}>
                <TD className="font-medium">{item.name}</TD>
                <TD>{item.category ?? "—"}</TD>
                <TD>{formatCurrency(money(item.defaultAmount))}</TD>
                <TD>{item.order}</TD>
                <TD>{item.isActive ? "Active" : "Inactive"}</TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/fees/items/${item.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteFeeItem}
                      hidden={{ id: item.id }}
                      confirmText={`Delete fee item ${item.name}?`}
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
