import Link from "next/link";
import { Plus } from "lucide-react";
import type { InvoiceStatus } from "@prisma/client";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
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
import { InvoiceBadge } from "@/components/superadmin/badges";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatCurrency, formatDate, money } from "@/lib/utils";

export const metadata = { title: "Invoices" };

const STATUSES = ["", "DRAFT", "SENT", "PARTIAL", "PAID", "OVERDUE", "VOID"];

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePlatformAdmin();
  const { status = "" } = await searchParams;

  const invoices = await prisma.invoice.findMany({
    where: STATUSES.includes(status) && status ? { status: status as InvoiceStatus } : {},
    orderBy: { createdAt: "desc" },
    include: { project: { select: { name: true, slug: true } } },
  });

  const totals = invoices.reduce(
    (acc, invoice) => {
      acc.total += money(invoice.total);
      acc.paid += money(invoice.amountPaid);
      return acc;
    },
    { total: 0, paid: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Seat-based subscription invoices across every project."
        actions={
          <Link href="/superadmin/invoices/new">
            <Button>
              <Plus className="h-4 w-4" /> Generate invoice
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {STATUSES.map((option) => (
          <Link
            key={option || "all"}
            href={option ? `/superadmin/invoices?status=${option}` : "/superadmin/invoices"}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              status === option
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/70"
            }`}
          >
            {option || "All"}
          </Link>
        ))}
        <span className="ml-auto text-sm text-muted-foreground">
          {invoices.length} invoices · {formatCurrency(totals.paid)} collected /{" "}
          {formatCurrency(totals.total)} billed
        </span>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Invoice</TH>
            <TH>Project</TH>
            <TH>Period</TH>
            <TH>Issued</TH>
            <TH>Total</TH>
            <TH>Paid</TH>
            <TH>Balance</TH>
            <TH>Status</TH>
          </TR>
        </THead>
        <TBody>
          {invoices.length === 0 ? (
            <EmptyRow colSpan={8} message="No invoices match this filter." />
          ) : (
            invoices.map((invoice) => {
              const balance = money(invoice.total) - money(invoice.amountPaid);
              return (
                <TR key={invoice.id}>
                  <TD>
                    <Link
                      href={`/superadmin/invoices/${invoice.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {invoice.number}
                    </Link>
                  </TD>
                  <TD>{invoice.project.name}</TD>
                  <TD className="text-muted-foreground">
                    {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
                  </TD>
                  <TD className="text-muted-foreground">
                    {formatDate(invoice.issueDate)}
                  </TD>
                  <TD>{formatCurrency(money(invoice.total))}</TD>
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
