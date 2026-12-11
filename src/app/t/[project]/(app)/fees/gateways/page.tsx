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
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { settleGatewayTxn } from "@/server/actions/fees-bulk";
import { formatCurrency, formatDateTime, money } from "@/lib/utils";

export const metadata = { title: "Online payments" };

const TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  COMPLETED: "success",
  INITIATED: "warning",
  PENDING: "warning",
  FAILED: "danger",
  CANCELLED: "danger",
};

export default async function FeeGatewaysPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const transactions = await prisma.paymentGatewayTxn.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const pending = transactions.filter(
    (row) => row.status !== "COMPLETED" && row.status !== "FAILED" && row.status !== "CANCELLED",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Online payments"
        description="Payments a gateway has reported. Settling one records it against its bill and marks the bill paid."
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="warning">{pending.length} waiting</Badge>
        <Badge tone="success">
          {transactions.filter((row) => row.status === "COMPLETED").length} settled
        </Badge>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Gateway</TH>
            <TH>Reference</TH>
            <TH>Purpose</TH>
            <TH>Bill</TH>
            <TH>Amount</TH>
            <TH>Reported</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {transactions.length === 0 ? (
            <EmptyRow colSpan={8} message="No online payment has been reported yet." />
          ) : (
            transactions.map((row) => (
              <TR key={row.id}>
                <TD className="font-medium">{row.provider}</TD>
                <TD className="font-mono text-xs">{row.refNo}</TD>
                <TD>{row.purpose}</TD>
                <TD>{row.invoiceNumber ?? "—"}</TD>
                <TD>{formatCurrency(money(row.amount))}</TD>
                <TD className="text-xs text-muted-foreground">
                  {formatDateTime(row.createdAt)}
                </TD>
                <TD>
                  <Badge tone={TONE[row.status] ?? "neutral"}>{row.status}</Badge>
                </TD>
                <TD className="text-right">
                  {row.status === "COMPLETED" || row.status === "FAILED" || row.status === "CANCELLED" ? null : (
                    <ConfirmForm
                      action={settleGatewayTxn}
                      hidden={{ id: row.id }}
                      confirmText={`Settle this ${row.provider} payment of ${formatCurrency(money(row.amount))} on ${row.invoiceNumber ?? "no bill"}?`}
                    >
                      Settle
                    </ConfirmForm>
                  )}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
