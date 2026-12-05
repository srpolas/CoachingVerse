import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Badge, Card, CardContent } from "@/components/ui/card";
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
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { togglePackage } from "@/server/actions/platform";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Packages" };

export default async function PackagesPage() {
  await requirePlatformAdmin();
  const packages = await prisma.package.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      subscriptions: {
        where: { status: "ACTIVE" },
        select: { id: true, project: { select: { name: true } } },
      },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Packages"
        description="Pricing tiers sold by included and extra student/teacher seats."
        actions={
          <Link href="/superadmin/packages/new">
            <Button>
              <Plus className="h-4 w-4" /> New package
            </Button>
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        {packages.map((pkg) => (
          <Card key={pkg.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold">{pkg.name}</p>
                <p className="text-xs text-muted-foreground">
                  {pkg.billingCycle === "MONTHLY" ? "Monthly" : "Yearly"}
                </p>
              </div>
              <Badge tone={pkg.isActive ? "success" : "neutral"}>
                {pkg.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <p className="mt-3 text-2xl font-semibold">
              {formatCurrency(money(pkg.basePrice))}
              <span className="text-sm font-normal text-muted-foreground">
                /{pkg.billingCycle === "MONTHLY" ? "mo" : "yr"}
              </span>
            </p>
            {pkg.description ? (
              <p className="mt-1 text-sm text-muted-foreground">{pkg.description}</p>
            ) : null}
            <div className="mt-4 space-y-1 text-sm">
              <p>
                Includes <strong>{pkg.includedStudents}</strong> students ·{" "}
                <strong>{pkg.includedTeachers}</strong> teachers
              </p>
              <p className="text-muted-foreground">
                Extra student: {formatCurrency(money(pkg.extraStudentPrice))} · Extra
                teacher: {formatCurrency(money(pkg.extraTeacherPrice))}
              </p>
              <p className="text-muted-foreground">
                {pkg.subscriptions.length} active subscription
                {pkg.subscriptions.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Link href={`/superadmin/packages/${pkg.id}/edit`}>
                <Button variant="outline" size="sm">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              </Link>
              <form action={togglePackage}>
                <input type="hidden" name="id" value={pkg.id} />
                <input
                  type="hidden"
                  name="isActive"
                  value={pkg.isActive ? "false" : "true"}
                />
                <Button variant="ghost" size="sm" type="submit">
                  {pkg.isActive ? "Deactivate" : "Activate"}
                </Button>
              </form>
            </div>
          </Card>
        ))}
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Package</TH>
            <TH>Cycle</TH>
            <TH>Base</TH>
            <TH>Included</TH>
            <TH>Extra prices</TH>
            <TH>Active subscriptions</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {packages.length === 0 ? (
            <EmptyRow colSpan={7} message="No packages yet." />
          ) : (
            packages.map((pkg) => (
              <TR key={pkg.id}>
                <TD className="font-medium">{pkg.name}</TD>
                <TD>{pkg.billingCycle}</TD>
                <TD>{formatCurrency(money(pkg.basePrice))}</TD>
                <TD>
                  {pkg.includedStudents} students / {pkg.includedTeachers} teachers
                </TD>
                <TD>
                  {formatCurrency(money(pkg.extraStudentPrice))} /{" "}
                  {formatCurrency(money(pkg.extraTeacherPrice))}
                </TD>
                <TD>
                  {pkg.subscriptions.length === 0
                    ? "—"
                    : pkg.subscriptions.map((s) => s.project.name).join(", ")}
                </TD>
                <TD className="text-right">
                  <Link
                    href={`/superadmin/packages/${pkg.id}/edit`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Edit
                  </Link>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
      <Card className="bg-muted/40">
        <CardContent className="p-4 text-sm text-muted-foreground">
          Invoice formula: base price + extra student seats beyond the included
          count × per-student price + extra teacher seats × per-teacher price.
          Quotas are set per project on its subscription.
        </CardContent>
      </Card>
    </div>
  );
}
