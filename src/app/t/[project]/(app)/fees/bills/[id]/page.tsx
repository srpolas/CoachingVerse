import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { InvoiceBadge } from "@/components/superadmin/badges";
import { FeePaymentForm } from "@/components/fees/fee-payment-form";
import { FeeWaiverForm } from "@/components/fees/fee-waiver-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatCurrency, formatDate, formatDateTime, money, monthName } from "@/lib/utils";

export default async function FeeBillDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const invoice = await prisma.feeInvoice.findFirst({
    where: { id, projectId: project.id },
    include: {
      student: { include: { class: true } },
      class: true,
      items: true,
      transactions: true,
      waivers: true,
    },
  });
  if (!invoice) notFound();

  const total = money(invoice.amount);
  const paid = money(invoice.amountPaid);
  const balance = total - paid;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Invoice ${invoice.number}`}
        description={`${invoice.student.name} · ${invoice.class.name} · ${monthName(
          invoice.month,
        )} ${invoice.year}`}
        actions={
          <>
            <PrintButton label="Print receipt" />
            <Link href="/fees/bills">
              <Button variant="outline">Back to bills</Button>
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <InvoiceBadge status={invoice.status} />
        <span className="text-sm text-muted-foreground">
          Billed {formatDate(invoice.billDate)}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Invoice amount</p>
          <p className="mt-1 text-2xl font-semibold">{formatCurrency(total)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Paid</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600">
            {formatCurrency(paid)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Balance</p>
          <p className="mt-1 text-2xl font-semibold">{formatCurrency(balance)}</p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Particulars</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Description</TH>
                <TH className="text-right">Amount</TH>
              </TR>
            </THead>
            <TBody>
              {invoice.items.length === 0 ? (
                <EmptyRow colSpan={2} message="No line items." />
              ) : (
                invoice.items.map((item) => (
                  <TR key={item.id}>
                    <TD>{item.description}</TD>
                    <TD className="text-right">{formatCurrency(money(item.amount))}</TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Record payment</CardTitle>
          </CardHeader>
          <CardContent>
            <FeePaymentForm invoiceId={invoice.id} balance={balance} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Waiver</CardTitle>
          </CardHeader>
          <CardContent>
            <FeeWaiverForm invoiceId={invoice.id} outstanding={balance} />
            {invoice.waivers.length > 0 ? (
              <div className="mt-4 space-y-2 text-sm">
                {invoice.waivers.map((waiver) => (
                  <div
                    key={waiver.id}
                    className="rounded-lg border border-border p-2"
                  >
                    <p className="font-medium">
                      {formatCurrency(money(waiver.amount))} waived
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {waiver.reason} · {formatDate(waiver.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ledger</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Type</TH>
                <TH>Amount</TH>
                <TH>Method</TH>
                <TH>Reference</TH>
                <TH>Remarks</TH>
              </TR>
            </THead>
            <TBody>
              {invoice.transactions.length === 0 ? (
                <EmptyRow colSpan={6} message="No transactions." />
              ) : (
                invoice.transactions.map((transaction) => (
                  <TR key={transaction.id}>
                    <TD className="text-muted-foreground">
                      {formatDateTime(transaction.date)}
                    </TD>
                    <TD>{transaction.type}</TD>
                    <TD
                      className={
                        transaction.type === "CREDIT"
                          ? "font-medium text-emerald-600"
                          : "font-medium"
                      }
                    >
                      {formatCurrency(money(transaction.amount))}
                    </TD>
                    <TD>{transaction.method ?? "—"}</TD>
                    <TD className="text-muted-foreground">
                      {transaction.reference ?? "—"}
                    </TD>
                    <TD className="text-muted-foreground">
                      {transaction.remarks ?? "—"}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
