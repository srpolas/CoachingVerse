import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { FeeBulkTools } from "@/components/fees/fee-bulk-tools";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { assignFeePackage, toggleFeeLock } from "@/server/actions/fees";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Student fee accounts" };

export default async function FeeAccountsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [students, packages, classes, houses] = await Promise.all([
    prisma.student.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
      take: 300,
      include: {
        class: { select: { name: true } },
        feeAccount: { include: { package: true } },
      },
    }),
    prisma.feePackage.findMany({
      where: { projectId: project.id, deletedAt: null, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { order: "asc" },
      select: { id: true, name: true, classId: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student fee accounts"
        description="Assign packages, track balances and lock payments."
      />

      <Card>
        <CardHeader>
          <CardTitle>Work on a whole class</CardTitle>
        </CardHeader>
        <CardContent>
          <FeeBulkTools
            classes={classes.map((cls) => ({ value: cls.id, label: cls.name }))}
            sections={houses.map((house) => ({
              value: house.id,
              label: house.name,
              classId: house.classId,
            }))}
            packages={packages.map((pkg) => ({
              value: pkg.id,
              label: `${pkg.name} — ${formatCurrency(money(pkg.amount))}`,
            }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assign a package</CardTitle>
        </CardHeader>
        <CardContent>
          <RecordForm
            action={assignFeePackage}
            submitLabel="Assign package"
            fields={[
              {
                name: "studentId",
                label: "Student",
                type: "select",
                required: true,
                options: students.map((student) => ({
                  value: student.id,
                  label: `${student.class.name} · ${student.roll} — ${student.name}`,
                })),
              },
              {
                name: "packageId",
                label: "Fee package",
                type: "select",
                required: true,
                options: packages.map((pkg) => ({
                  value: pkg.id,
                  label: `${pkg.name} — ${formatCurrency(money(pkg.amount))}`,
                })),
              },
            ]}
          />
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Student</TH>
            <TH>Class</TH>
            <TH>Package</TH>
            <TH>Balance</TH>
            <TH>Status</TH>
            <TH>Locked</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {students.length === 0 ? (
            <EmptyRow colSpan={7} message="No students yet." />
          ) : (
            students.map((student) => {
              const account = student.feeAccount;
              return (
                <TR key={student.id}>
                  <TD>
                    <Link
                      href={`/students/${student.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {student.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{student.code}</p>
                  </TD>
                  <TD>{student.class.name}</TD>
                  <TD>{account?.package?.name ?? "—"}</TD>
                  <TD>{formatCurrency(money(account?.balance ?? 0))}</TD>
                  <TD>
                    <Badge
                      tone={
                        account?.status === "PAID"
                          ? "success"
                          : account?.status === "PARTIAL"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {account?.status ?? "NO ACCOUNT"}
                    </Badge>
                  </TD>
                  <TD>{account?.isLocked ? "Yes" : "No"}</TD>
                  <TD className="text-right">
                    {account ? (
                      <ConfirmForm
                        action={toggleFeeLock}
                        hidden={{
                          studentId: student.id,
                          locked: account.isLocked ? "false" : "true",
                        }}
                        confirmText={
                          account.isLocked
                            ? `Unlock payments for ${student.name}?`
                            : `Lock payments for ${student.name}?`
                        }
                        variant="ghost"
                      >
                        {account.isLocked ? "Unlock" : "Lock"}
                      </ConfirmForm>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TD>
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
