import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@/components/ui/card";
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
import { Select } from "@/components/ui/input";
import { RecordForm } from "@/components/forms/record-form";
import { InvoiceBadge } from "@/components/superadmin/badges";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { generateClassBills } from "@/server/actions/fees";
import {
  CustomBillForm,
  LateFeeForm,
  MultiClassBillsForm,
} from "@/components/fees/fee-bills-tools";
import { formatCurrency, money, monthName } from "@/lib/utils";
import { calendarDateInput } from "@/lib/utils";

export const metadata = { title: "Fee bills" };

export default async function FeeBillsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; year?: string; month?: string }>;
}) {
  const slug = (await params).project;
  const now = new Date();
  const {
    classId = "",
    year = String(now.getFullYear()),
    month = String(now.getMonth() + 1),
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const yearNum = Number(year);
  const monthNum = Number(month);

  const [classes, invoices] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.feeInvoice.findMany({
      where: {
        projectId: project.id,
        ...(classId ? { classId } : {}),
        ...(Number.isFinite(yearNum) ? { year: yearNum } : {}),
        ...(Number.isFinite(monthNum) ? { month: monthNum } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        student: { select: { name: true, code: true } },
        class: { select: { name: true } },
      },
    }),
  ]);

  // The custom bill form picks any active student of the institution.
  const studentsForBills = await prisma.student.findMany({
    where: { projectId: project.id, status: "ACTIVE", deletedAt: null },
    select: { id: true, name: true, code: true, class: { select: { name: true } } },
    orderBy: [{ classId: "asc" }, { roll: "asc" }],
    take: 1000,
  });

  const totals = invoices.reduce(
    (acc, invoice) => {
      acc.billed += money(invoice.amount);
      acc.paid += money(invoice.amountPaid);
      return acc;
    },
    { billed: 0, paid: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fee bills"
        description="Generate monthly invoices and collect payments."
        actions={
          <Link href="/fees/payments">
            <Button variant="outline">Payments &amp; ledger</Button>
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Generate monthly bills</CardTitle>
          <p className="text-sm text-muted-foreground">
            Creates one invoice per active student (skips students already billed
            for the month).
          </p>
        </CardHeader>
        <CardContent>
          <RecordForm
            action={generateClassBills}
            submitLabel="Generate bills"
            fields={[
              {
                name: "classId",
                label: "Class",
                type: "select",
                required: true,
                options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
              },
              { name: "year", label: "Year", type: "number", defaultValue: now.getFullYear() },
              {
                name: "month",
                label: "Month",
                type: "select",
                defaultValue: String(now.getMonth() + 1),
                options: Array.from({ length: 12 }, (_, index) => ({
                  value: String(index + 1),
                  label: monthName(index + 1),
                })),
              },
              {
                name: "billDate",
                label: "Bill date",
                type: "date",
                defaultValue: calendarDateInput(now),
              },
            ]}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Generate for several classes</CardTitle>
            <p className="text-sm text-muted-foreground">
              One bill per active student of each chosen class; a student
              already billed for the month is skipped.
            </p>
          </CardHeader>
          <CardContent>
            <MultiClassBillsForm
              classes={classes.map((cls) => ({ value: cls.id, label: cls.name }))}
              year={now.getFullYear()}
              month={now.getMonth() + 1}
              billDate={calendarDateInput(now)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Late fee</CardTitle>
            <p className="text-sm text-muted-foreground">
              Adds the fee to every unpaid bill of a month whose bill date is
              older than the grace days. Each bill gets it once.
            </p>
          </CardHeader>
          <CardContent>
            <LateFeeForm year={now.getFullYear()} month={now.getMonth() + 1} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Custom bill</CardTitle>
          <p className="text-sm text-muted-foreground">
            Bills one student for items you type in, apart from the monthly
            bills.
          </p>
        </CardHeader>
        <CardContent>
          <CustomBillForm
            students={studentsForBills.map((student) => ({
              value: student.id,
              label: `${student.class.name} · ${student.code} — ${student.name}`,
            }))}
            year={now.getFullYear()}
            month={now.getMonth() + 1}
            billDate={calendarDateInput(now)}
          />
        </CardContent>
      </Card>

      <form method="get" className="flex flex-wrap items-end gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Class</label>
          <Select name="classId" defaultValue={classId} className="w-44">
            <option value="">All classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Year</label>
          <input
            name="year"
            type="number"
            defaultValue={year}
            className="h-10 w-28 rounded-lg border border-input bg-background px-3 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Month</label>
          <Select name="month" defaultValue={String(monthNum)} className="w-36">
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {monthName(index + 1)}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
        <span className="ml-auto text-sm text-muted-foreground">
          {invoices.length} bills · {formatCurrency(totals.paid)} collected /{" "}
          {formatCurrency(totals.billed)} billed
        </span>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Invoice</TH>
            <TH>Student</TH>
            <TH>Class</TH>
            <TH>Period</TH>
            <TH>Amount</TH>
            <TH>Paid</TH>
            <TH>Balance</TH>
            <TH>Status</TH>
          </TR>
        </THead>
        <TBody>
          {invoices.length === 0 ? (
            <EmptyRow colSpan={8} message="No bills for this period." />
          ) : (
            invoices.map((invoice) => {
              const balance = money(invoice.amount) - money(invoice.amountPaid);
              return (
                <TR key={invoice.id}>
                  <TD>
                    <Link
                      href={`/fees/bills/${invoice.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {invoice.number}
                    </Link>
                  </TD>
                  <TD>{invoice.student.name}</TD>
                  <TD>{invoice.class.name}</TD>
                  <TD className="text-muted-foreground">
                    {monthName(invoice.month)} {invoice.year}
                  </TD>
                  <TD>{formatCurrency(money(invoice.amount))}</TD>
                  <TD>{formatCurrency(money(invoice.amountPaid))}</TD>
                  <TD>
                    {balance > 0 ? (
                      <Badge tone="warning">{formatCurrency(balance)}</Badge>
                    ) : (
                      <Badge tone="success">Settled</Badge>
                    )}
                  </TD>
                  <TD>
                    <InvoiceBadge status={invoice.status} />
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
