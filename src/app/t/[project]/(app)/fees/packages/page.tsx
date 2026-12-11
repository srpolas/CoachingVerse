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
import { deleteFeePackage } from "@/server/actions/fees";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Fee packages" };

export default async function FeePackagesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const packages = await prisma.feePackage.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { name: "asc" },
    include: {
      class: { select: { name: true } },
      _count: { select: { accounts: true } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee packages"
        description="Monthly amounts assigned to students, used when generating bills."
        actions={
          <Link href="/fees/packages/new">
            <Button>
              <Plus className="h-4 w-4" /> Add package
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Package</TH>
            <TH>Class</TH>
            <TH>Amount</TH>
            <TH>Students</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {packages.length === 0 ? (
            <EmptyRow colSpan={6} message="No fee packages yet." />
          ) : (
            packages.map((pkg) => (
              <TR key={pkg.id}>
                <TD className="font-medium">{pkg.name}</TD>
                <TD>{pkg.class?.name ?? "All classes"}</TD>
                <TD>{formatCurrency(money(pkg.amount))}</TD>
                <TD>{pkg._count.accounts}</TD>
                <TD>{pkg.isActive ? "Active" : "Inactive"}</TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/fees/packages/${pkg.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <Link
                      href={`/fees/packages/${pkg.id}/clone`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Copy
                    </Link>
                    <ConfirmForm
                      action={deleteFeePackage}
                      hidden={{ id: pkg.id }}
                      confirmText={`Delete fee package ${pkg.name}?`}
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
