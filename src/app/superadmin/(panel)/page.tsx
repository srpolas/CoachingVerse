import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CreditCard,
  FolderKanban,
  ReceiptText,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  StatCard,
} from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { PageHeader } from "@/components/ui/layout";
import {
  InvoiceBadge,
  ProjectStatusBadge,
} from "@/components/superadmin/badges";
import { prisma } from "@/lib/db";
import { calculateSubscriptionInvoice, monthlyEquivalent } from "@/lib/invoices";
import { formatCurrency, formatDate, money } from "@/lib/utils";
import { requirePlatformAdmin } from "@/lib/auth/guards";

export const metadata = { title: "Platform dashboard" };

export default async function PlatformDashboardPage() {
  await requirePlatformAdmin();

  const [projects, activeSubscriptions, pendingRequests, outstanding, recentInvoices, requests] =
    await Promise.all([
      prisma.project.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          subscriptions: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
            take: 1,
            include: { package: true },
          },
        },
      }),
      prisma.subscription.findMany({
        where: { status: "ACTIVE" },
        include: { package: true },
      }),
      prisma.quotaRequest.count({ where: { status: "PENDING" } }),
      prisma.invoice.aggregate({
        where: { status: { in: ["SENT", "PARTIAL", "OVERDUE"] } },
        _sum: { total: true, amountPaid: true },
      }),
      prisma.invoice.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { project: { select: { name: true, slug: true } } },
      }),
      prisma.quotaRequest.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { project: { select: { name: true, slug: true } } },
      }),
    ]);

  let mrr = 0;
  for (const sub of activeSubscriptions) {
    const calc = calculateSubscriptionInvoice(
      {
        basePrice: money(sub.package.basePrice),
        includedStudents: sub.package.includedStudents,
        includedTeachers: sub.package.includedTeachers,
        extraStudentPrice: money(sub.package.extraStudentPrice),
        extraTeacherPrice: money(sub.package.extraTeacherPrice),
      },
      { studentQuota: sub.studentQuota, teacherQuota: sub.teacherQuota },
    );
    mrr += monthlyEquivalent(calc.total, sub.billingCycle);
  }

  const totalOutstanding =
    money(outstanding._sum.total ?? 0) - money(outstanding._sum.amountPaid ?? 0);

  const activeCount = projects.filter((p) => p.status === "ACTIVE").length;
  const trialCount = projects.filter((p) => p.status === "TRIAL").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        description="Projects, subscriptions and money collected across the CoachingVerse platform."
        actions={
          <Link
            href="/superadmin/projects/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <FolderKanban className="h-4 w-4" /> New project
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total projects"
          value={projects.length}
          hint={`${activeCount} active · ${trialCount} trial`}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard
          label="Active subscriptions"
          value={activeSubscriptions.length}
          hint="Billed by student & teacher seats"
          icon={<TrendingUp className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Monthly recurring revenue"
          value={formatCurrency(mrr)}
          hint="List price, monthly-normalized"
          icon={<CreditCard className="h-5 w-5" />}
          tone="info"
        />
        <StatCard
          label="Outstanding invoices"
          value={formatCurrency(totalOutstanding)}
          hint={`${pendingRequests} quota request${pendingRequests === 1 ? "" : "s"} pending`}
          icon={<ReceiptText className="h-5 w-5" />}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent invoices</CardTitle>
              <p className="text-sm text-muted-foreground">
                Latest subscription charges across all projects.
              </p>
            </div>
            <Link
              href="/superadmin/invoices"
              className="text-sm font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <Table className="border-0">
              <THead>
                <TR>
                  <TH>Invoice</TH>
                  <TH>Project</TH>
                  <TH>Total</TH>
                  <TH>Status</TH>
                  <TH>Issued</TH>
                </TR>
              </THead>
              <TBody>
                {recentInvoices.length === 0 ? (
                  <EmptyRow colSpan={5} message="No invoices yet." />
                ) : (
                  recentInvoices.map((invoice) => (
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
                      <TD>{formatCurrency(money(invoice.total))}</TD>
                      <TD>
                        <InvoiceBadge status={invoice.status} />
                      </TD>
                      <TD className="text-muted-foreground">
                        {formatDate(invoice.issueDate)}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Quota requests</CardTitle>
              <p className="text-sm text-muted-foreground">
                Seat increases waiting for approval.
              </p>
            </div>
            <Badge tone="warning">{pendingRequests}</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nothing pending.
              </p>
            ) : (
              requests.map((request) => (
                <Link
                  key={request.id}
                  href="/superadmin/quota-requests"
                  className="block rounded-xl border border-border p-3 transition-colors hover:bg-muted/50"
                >
                  <p className="text-sm font-medium">{request.project.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {request.type === "STUDENTS" ? "Students" : "Teachers"}:{" "}
                    {request.currentLimit} → {request.requestedLimit}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Projects</CardTitle>
            <p className="text-sm text-muted-foreground">
              Subscription and quota status for every tenant.
            </p>
          </div>
          <Link
            href="/superadmin/projects"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Manage <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Project</TH>
                <TH>Status</TH>
                <TH>Package</TH>
                <TH>Student quota</TH>
                <TH>Teacher quota</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {projects.length === 0 ? (
                <EmptyRow colSpan={6} message="No projects yet." />
              ) : (
                projects.slice(0, 8).map((project) => {
                  const sub = project.subscriptions[0];
                  return (
                    <TR key={project.id}>
                      <TD>
                        <div>
                          <p className="font-medium">{project.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {project.slug}
                          </p>
                        </div>
                      </TD>
                      <TD>
                        <ProjectStatusBadge status={project.status} />
                      </TD>
                      <TD>{sub?.package.name ?? "—"}</TD>
                      <TD>{sub?.studentQuota ?? "—"}</TD>
                      <TD>{sub?.teacherQuota ?? "—"}</TD>
                      <TD className="text-right">
                        <Link
                          href={`/superadmin/projects/${project.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Open
                        </Link>
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

