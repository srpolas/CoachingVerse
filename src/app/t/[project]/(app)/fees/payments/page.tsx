import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { rollbackFeePayment } from "@/server/actions/fees-bulk";
import { formatCurrency, formatDateTime, money } from "@/lib/utils";

export const metadata = { title: "Fee payments" };

export default async function FeePaymentsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const transactions = await prisma.feeTransaction.findMany({
    where: { projectId: project.id },
    orderBy: { date: "desc" },
    take: 100,
    include: {
      student: { select: { name: true, code: true } },
      invoice: { select: { id: true, number: true } },
    },
  });

  const credits = transactions
    .filter((transaction) => transaction.type === "CREDIT")
    .reduce((sum, transaction) => sum + money(transaction.amount), 0);
  const debits = transactions
    .filter((transaction) => transaction.type === "DEBIT")
    .reduce((sum, transaction) => sum + money(transaction.amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & ledger"
        description="Every fee debit and credit across the project."
        actions={
          <Link
            href="/fees/bills"
            className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
          >
            Back to bills
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="success">Collected {formatCurrency(credits)}</Badge>
        <Badge tone="warning">Billed {formatCurrency(debits)}</Badge>
        <Badge tone="outline">Latest 100 transactions</Badge>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Date</TH>
            <TH>Student</TH>
            <TH>Invoice</TH>
            <TH>Type</TH>
            <TH>Amount</TH>
            <TH>Method</TH>
            <TH>Reference</TH>
            <TH>Remarks</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {transactions.length === 0 ? (
            <EmptyRow colSpan={9} message="No transactions yet." />
          ) : (
            transactions.map((transaction) => (
              <TR key={transaction.id}>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDateTime(transaction.date)}
                </TD>
                <TD>
                  <p className="font-medium">{transaction.student.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {transaction.student.code}
                  </p>
                </TD>
                <TD>
                  {transaction.invoice ? (
                    <Link
                      href={`/fees/bills/${transaction.invoice.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      {transaction.invoice.number}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TD>
                <TD>
                  <Badge tone={transaction.type === "CREDIT" ? "success" : "warning"}>
                    {transaction.type}
                  </Badge>
                </TD>
                <TD className="font-medium">
                  {formatCurrency(money(transaction.amount))}
                </TD>
                <TD>{transaction.method ?? "—"}</TD>
                <TD className="text-muted-foreground">
                  {transaction.reference ?? "—"}
                </TD>
                <TD className="max-w-56 truncate text-muted-foreground">
                  {transaction.remarks ?? "—"}
                  {transaction.rolledBack ? (
                    <Badge tone="danger">Rolled back</Badge>
                  ) : null}
                </TD>
                <TD className="text-right">
                  {transaction.type === "CREDIT" ? (
                    <div className="flex flex-col items-end gap-1">
                      <Link
                        href={`/fees/payments/${transaction.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Receipt
                      </Link>
                      {transaction.rolledBack ? null : (
                        <ConfirmForm
                          action={rollbackFeePayment}
                          hidden={{ id: transaction.id }}
                          confirmText="Roll back this payment? The invoice and the student's balance are put back; the entry stays in the ledger."
                          variant="ghost"
                        >
                          Roll back
                        </ConfirmForm>
                      )}
                    </div>
                  ) : null}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
