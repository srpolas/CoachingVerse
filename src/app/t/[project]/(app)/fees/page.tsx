import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Fees" };

export default async function FeesDashboardPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const [currentBills, accounts, payments, recent] = await Promise.all([
    prisma.feeInvoice.findMany({
      where: { projectId: project.id, year, month },
      select: { amount: true, amountPaid: true, status: true },
    }),
    prisma.studentFeeAccount.findMany({
      where: { projectId: project.id },
      select: { balance: true, isLocked: true },
    }),
    prisma.feeTransaction.findMany({
      where: {
        projectId: project.id,
        type: "CREDIT",
        rolledBack: false,
        date: {
          gte: new Date(Date.UTC(year, month - 1, 1)),
          lt: new Date(Date.UTC(year, month, 1)),
        },
      },
      select: { amount: true },
    }),
    prisma.feeTransaction.findMany({
      where: { projectId: project.id, type: "CREDIT", rolledBack: false },
      orderBy: { date: "desc" },
      take: 8,
      include: {
        student: { select: { name: true, code: true } },
        invoice: { select: { number: true } },
      },
    }),
  ]);

  const billed = currentBills.reduce((sum, bill) => sum + money(bill.amount), 0);
  const paidThisMonth = payments.reduce((sum, row) => sum + money(row.amount), 0);
  const dueThisMonth = Math.max(0, billed - paidThisMonth);
  const outstanding = accounts.reduce((sum, row) => sum + Math.max(0, money(row.balance)), 0);
  const locked = accounts.filter((row) => row.isLocked).length;

  const links = [
    { href: "/fees/items", title: "Fee items", body: "The building blocks of a package." },
    { href: "/fees/packages", title: "Fee packages", body: "What a class pays, item by item." },
    { href: "/fees/accounts", title: "Student accounts", body: "Balances, packages and payment locks." },
    { href: "/fees/bills", title: "Bills", body: "Generate monthly and custom bills." },
    { href: "/fees/payments", title: "Payments", body: "Receipts and rollbacks." },
    { href: "/fees/settings", title: "Billing settings", body: "Billing day per class." },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fees"
        description="Where the month's billing stands, and the way into each part of the ledger."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Billed this month", value: formatCurrency(billed), note: `${currentBills.length} bill(s)` },
          { label: "Collected this month", value: formatCurrency(paidThisMonth), note: `${payments.length} payment(s)` },
          { label: "Outstanding", value: formatCurrency(outstanding), note: `${accounts.length} account(s)` },
          { label: "Locked accounts", value: String(locked), note: "Payments are refused" },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-2xl font-semibold">{stat.value}</p>
            <p className="text-xs text-muted-foreground">{stat.note}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-muted/40"
          >
            <p className="font-semibold">{link.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{link.body}</p>
          </Link>
        ))}
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Recent payments</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payment recorded yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {recent.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="font-medium">{row.student.name}</span>
                <span className="text-xs text-muted-foreground">{row.student.code}</span>
                <span className="ml-auto font-semibold">{formatCurrency(money(row.amount))}</span>
                <span className="text-xs text-muted-foreground">
                  {row.invoice?.number ?? "no bill"} ·{" "}
                  {row.date.toISOString().slice(0, 10)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
