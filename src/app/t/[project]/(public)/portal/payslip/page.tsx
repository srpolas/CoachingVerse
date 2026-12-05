import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { lookupStudent } from "@/lib/public";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Payslip" };
export const dynamic = "force-dynamic";

type Lookup = Awaited<ReturnType<typeof lookupStudent>>;
type PayslipStudent = Extract<Lookup, { ok: true }>["student"];

export default async function PublicPayslipPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ code?: string; mobile?: string }>;
}) {
  const { project: slug } = await params;
  const { code = "", mobile = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  let error = "";
  let student: PayslipStudent | null = null;
  let account: Awaited<ReturnType<typeof loadAccount>> = null;
  let invoices: Awaited<ReturnType<typeof loadInvoices>> = [];
  let transactions: Awaited<ReturnType<typeof loadTransactions>> = [];

  async function loadAccount(projectId: string, studentId: string) {
    return prisma.studentFeeAccount.findFirst({
      where: { projectId, studentId },
    });
  }
  async function loadInvoices(projectId: string, studentId: string) {
    return prisma.feeInvoice.findMany({
      where: { projectId, studentId },
      orderBy: [{ year: "desc" }, { month: "desc" }],
      take: 24,
    });
  }
  async function loadTransactions(projectId: string, studentId: string) {
    return prisma.feeTransaction.findMany({
      where: { projectId, studentId },
      orderBy: { date: "desc" },
      take: 50,
    });
  }

  if (code.trim() && mobile.trim()) {
    const lookup = await lookupStudent(project.id, code, mobile);
    if (!lookup.ok) {
      error = lookup.reason;
    } else {
      student = lookup.student;
      [account, invoices, transactions] = await Promise.all([
        loadAccount(project.id, lookup.student.id),
        loadInvoices(project.id, lookup.student.id),
        loadTransactions(project.id, lookup.student.id),
      ]);
    }
  }

  const orgName = project.settings?.orgName ?? project.name;
  const monthLabel = (year: number, month: number) =>
    `${new Date(year, month - 1, 1).toLocaleString("en", { month: "long" })} ${year}`;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Fee statement"
          description="Bills and payments — enter your student code and a contact number on file."
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Student code
            <Input name="code" defaultValue={code} className="w-44" />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Guardian / student mobile
            <Input name="mobile" defaultValue={mobile} className="w-52" />
          </label>
          <Button type="submit">Show statement</Button>
        </form>
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      </div>

      {student ? (
        <div className="rounded-xl border border-border bg-card p-6 print:border-black">
          <div className="text-center">
            <h1 className="text-lg font-bold">{orgName}</h1>
            <p className="text-sm text-muted-foreground">Fee statement</p>
          </div>

          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            <p>
              <span className="text-muted-foreground">Name:</span>{" "}
              <span className="font-semibold">{student.name}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Code:</span> {student.code}
            </p>
            <p>
              <span className="text-muted-foreground">Class:</span>{" "}
              {student.class.name}
            </p>
            <p>
              <span className="text-muted-foreground">Outstanding balance:</span>{" "}
              <span className="font-semibold">
                {money(Number(account?.balance ?? 0))}
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">Status:</span>{" "}
              {account?.status ?? "No account"}
            </p>
            <p>
              <span className="text-muted-foreground">Printed:</span>{" "}
              {formatDate(new Date())}
            </p>
          </div>

          <h2 className="mt-6 text-sm font-semibold">Bills</h2>
          <Table className="mt-2">
            <THead>
              <TR>
                <TH>Bill</TH>
                <TH>Month</TH>
                <TH>Amount</TH>
                <TH>Paid</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {invoices.length === 0 ? (
                <EmptyRow colSpan={5} message="No bills yet." />
              ) : (
                invoices.map((invoice) => (
                  <TR key={invoice.id}>
                    <TD className="font-mono text-xs">{invoice.number}</TD>
                    <TD>{monthLabel(invoice.year, invoice.month)}</TD>
                    <TD>{money(Number(invoice.amount))}</TD>
                    <TD>{money(Number(invoice.amountPaid))}</TD>
                    <TD>{invoice.status}</TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>

          <h2 className="mt-6 text-sm font-semibold">Payments</h2>
          <Table className="mt-2">
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Type</TH>
                <TH>Amount</TH>
                <TH>Method</TH>
                <TH>Reference</TH>
              </TR>
            </THead>
            <TBody>
              {transactions.length === 0 ? (
                <EmptyRow colSpan={5} message="No transactions yet." />
              ) : (
                transactions.map((transaction) => (
                  <TR key={transaction.id}>
                    <TD>{formatDate(transaction.date)}</TD>
                    <TD>{transaction.type}</TD>
                    <TD>{money(Number(transaction.amount))}</TD>
                    <TD>{transaction.method ?? "—"}</TD>
                    <TD className="font-mono text-xs">
                      {transaction.reference ?? "—"}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>

          <div className="no-print mt-6">
            <PrintButton label="Print statement" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
