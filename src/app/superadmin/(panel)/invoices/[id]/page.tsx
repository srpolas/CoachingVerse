import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Send } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { InvoiceBadge } from "@/components/superadmin/badges";
import { PaymentForm } from "@/components/superadmin/payment-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { markInvoiceSent, voidInvoice } from "@/server/actions/platform";
import { formatCurrency, formatDate, formatDateTime, money } from "@/lib/utils";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true, slug: true } },
      subscription: { include: { package: true } },
      items: { orderBy: { kind: "asc" } },
      payments: {
        orderBy: { paidAt: "desc" },
        include: { recordedBy: { select: { name: true } } },
      },
    },
  });
  if (!invoice) notFound();

  const total = money(invoice.total);
  const paid = money(invoice.amountPaid);
  const balance = total - paid;

  return (
    <div className="space-y-6">
      <PageHeader
        title={invoice.number}
        description={`${invoice.project.name} · ${invoice.subscription.package.name} subscription`}
        actions={
          <>
            <Link href="/superadmin/invoices">
              <Button variant="outline">Back</Button>
            </Link>
            {invoice.status === "DRAFT" ? (
              <form action={markInvoiceSent}>
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <Button type="submit">
                  <Send className="h-4 w-4" /> Mark sent
                </Button>
              </form>
            ) : null}
            {invoice.status !== "VOID" && money(invoice.amountPaid) === 0 ? (
              <form action={voidInvoice}>
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <Button type="submit" variant="destructive">
                  <Ban className="h-4 w-4" /> Void
                </Button>
              </form>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <InvoiceBadge status={invoice.status} />
        <span className="text-muted-foreground">
          Issued {formatDate(invoice.issueDate)} · due {formatDate(invoice.dueDate)}
        </span>
        <Link
          href={`/superadmin/projects/${invoice.project.id}`}
          className="font-medium text-primary hover:underline"
        >
          View project
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Invoice total</p>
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
          <p className="mt-1 text-2xl font-semibold">
            {formatCurrency(balance)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Line items</CardTitle>
          <p className="text-sm text-muted-foreground">
            Period {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Description</TH>
                <TH>Kind</TH>
                <TH>Qty</TH>
                <TH>Unit price</TH>
                <TH>Amount</TH>
              </TR>
            </THead>
            <TBody>
              {invoice.items.length === 0 ? (
                <EmptyRow colSpan={5} message="No line items." />
              ) : (
                invoice.items.map((item) => (
                  <TR key={item.id}>
                    <TD>{item.description}</TD>
                    <TD className="text-muted-foreground">{item.kind}</TD>
                    <TD>{item.quantity}</TD>
                    <TD>{formatCurrency(money(item.unitPrice))}</TD>
                    <TD className="font-medium">{formatCurrency(money(item.amount))}</TD>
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
            <CardTitle>Record a payment</CardTitle>
            <p className="text-sm text-muted-foreground">
              Manual payments only — gateways are a later phase.
            </p>
          </CardHeader>
          <CardContent>
            <PaymentForm invoiceId={invoice.id} balance={balance} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table className="border-0">
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Amount</TH>
                  <TH>Method</TH>
                  <TH>Reference</TH>
                  <TH>By</TH>
                </TR>
              </THead>
              <TBody>
                {invoice.payments.length === 0 ? (
                  <EmptyRow colSpan={5} message="No payments recorded." />
                ) : (
                  invoice.payments.map((payment) => (
                    <TR key={payment.id}>
                      <TD className="text-muted-foreground">
                        {formatDateTime(payment.paidAt)}
                      </TD>
                      <TD className="font-medium">
                        {formatCurrency(money(payment.amount))}
                      </TD>
                      <TD>{payment.method}</TD>
                      <TD className="text-muted-foreground">
                        {payment.reference ?? "—"}
                      </TD>
                      <TD className="text-muted-foreground">
                        {payment.recordedBy?.name ?? "—"}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
