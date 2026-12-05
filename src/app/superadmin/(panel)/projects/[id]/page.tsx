import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  ReceiptText,
  Save,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Badge,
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
import {
  InvoiceBadge,
  ProjectStatusBadge,
  RequestStatusBadge,
} from "@/components/superadmin/badges";
import { SubscriptionForm } from "@/components/superadmin/subscription-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { updateProjectStatus } from "@/server/actions/platform";
import { formatCurrency, formatDate, money } from "@/lib/utils";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      settings: true,
      subscriptions: {
        orderBy: { createdAt: "desc" },
        include: { package: true },
      },
      invoices: { orderBy: { createdAt: "desc" }, take: 10 },
      quotaRequests: { orderBy: { createdAt: "desc" }, take: 6 },
      users: { where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!project) notFound();

  const activeSub = project.subscriptions.find((s) => s.status === "ACTIVE");
  const [students, teachers, packages, auditLogs] = await Promise.all([
    prisma.student.count({
      where: { projectId: id, status: "ACTIVE", deletedAt: null },
    }),
    prisma.teacher.count({
      where: { projectId: id, status: true, deletedAt: null },
    }),
    prisma.package.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.platformAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      where: {
        OR: [
          { entity: "Project", entityId: id },
          { meta: { path: ["projectId"], equals: id } },
        ],
      },
      include: { actor: { select: { name: true } } },
    }),
  ]);

  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "lvh.me:3000";
  const tenantUrl = `http://${project.slug}.${rootDomain}`;
  const outstanding = project.invoices
    .filter((i) => !["PAID", "VOID"].includes(i.status))
    .reduce((sum, i) => sum + (money(i.total) - money(i.amountPaid)), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        description={`Tenant slug: ${project.slug} · ${tenantUrl}`}
        actions={
          <>
            <a href={tenantUrl} target="_blank" rel="noreferrer">
              <Button variant="outline">
                <ExternalLink className="h-4 w-4" /> Open tenant
              </Button>
            </a>
            {project.status !== "ACTIVE" ? (
              <form action={updateProjectStatus}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="status" value="ACTIVE" />
                <Button type="submit">
                  <PlayCircle className="h-4 w-4" /> Activate
                </Button>
              </form>
            ) : (
              <form action={updateProjectStatus}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="status" value="SUSPENDED" />
                <Button type="submit" variant="outline">
                  <PauseCircle className="h-4 w-4" /> Suspend
                </Button>
              </form>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProjectStatusBadge status={project.status} />
        {activeSub ? (
          <Badge tone="outline">{activeSub.package.name}</Badge>
        ) : (
          <Badge tone="danger">No active subscription</Badge>
        )}
        <Badge tone="outline">Created {formatDate(project.createdAt)}</Badge>
        {project.trialEndsAt ? (
          <Badge tone="warning">Trial ends {formatDate(project.trialEndsAt)}</Badge>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Students</p>
          <p className="mt-1 text-2xl font-semibold">
            {students}
            <span className="text-sm font-normal text-muted-foreground">
              {" "}/ {activeSub?.studentQuota ?? 0}
            </span>
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Teachers</p>
          <p className="mt-1 text-2xl font-semibold">
            {teachers}
            <span className="text-sm font-normal text-muted-foreground">
              {" "}/ {activeSub?.teacherQuota ?? 0}
            </span>
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Outstanding</p>
          <p className="mt-1 text-2xl font-semibold">
            {formatCurrency(outstanding)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Admin accounts</p>
          <p className="mt-1 text-2xl font-semibold">{project.users.length}</p>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Subscription &amp; quotas</CardTitle>
            <p className="text-sm text-muted-foreground">
              Changes apply to the next generated invoice.
            </p>
          </CardHeader>
          <CardContent>
            {activeSub ? (
              <SubscriptionForm
                projectId={project.id}
                current={{
                  packageId: activeSub.packageId,
                  studentQuota: activeSub.studentQuota,
                  teacherQuota: activeSub.teacherQuota,
                  billingCycle: activeSub.billingCycle,
                }}
                packages={packages.map((pkg) => ({
                  id: pkg.id,
                  name: `${pkg.name} — ${formatCurrency(money(pkg.basePrice))}/${
                    pkg.billingCycle === "MONTHLY" ? "mo" : "yr"
                  }`,
                  basePrice: money(pkg.basePrice),
                  includedStudents: pkg.includedStudents,
                  includedTeachers: pkg.includedTeachers,
                  extraStudentPrice: money(pkg.extraStudentPrice),
                  extraTeacherPrice: money(pkg.extraTeacherPrice),
                  billingCycle: pkg.billingCycle,
                }))}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                This project has no active subscription.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Project settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Organization" value={project.settings?.orgName ?? "—"} />
            <Row label="EIIN" value={project.settings?.eiin ?? "—"} />
            <Row label="Address" value={project.settings?.address ?? "—"} />
            <Row label="Phone" value={project.settings?.phone ?? "—"} />
            <Row label="Email" value={project.settings?.email ?? "—"} />
            <Row label="Timezone" value={project.timezone} />
            <Row label="Currency" value={project.currency} />
            {project.notes ? <Row label="Notes" value={project.notes} /> : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Invoices</CardTitle>
            <p className="text-sm text-muted-foreground">
              Seat-based subscription invoices for this project.
            </p>
          </div>
          {activeSub ? (
            <Link
              href={`/superadmin/invoices/new?subscriptionId=${activeSub.id}`}
            >
              <Button size="sm">
                <Plus className="h-4 w-4" /> Generate invoice
              </Button>
            </Link>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Invoice</TH>
                <TH>Period</TH>
                <TH>Total</TH>
                <TH>Paid</TH>
                <TH>Status</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {project.invoices.length === 0 ? (
                <EmptyRow colSpan={6} message="No invoices generated yet." />
              ) : (
                project.invoices.map((invoice) => (
                  <TR key={invoice.id}>
                    <TD>
                      <Link
                        href={`/superadmin/invoices/${invoice.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {invoice.number}
                      </Link>
                    </TD>
                    <TD className="text-muted-foreground">
                      {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
                    </TD>
                    <TD>{formatCurrency(money(invoice.total))}</TD>
                    <TD>{formatCurrency(money(invoice.amountPaid))}</TD>
                    <TD>
                      <InvoiceBadge status={invoice.status} />
                    </TD>
                    <TD className="text-right">
                      <Link
                        href={`/superadmin/invoices/${invoice.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        View
                      </Link>
                    </TD>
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
            <CardTitle>Quota requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {project.quotaRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">No requests.</p>
            ) : (
              project.quotaRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {request.type === "STUDENTS" ? "Students" : "Teachers"}:{" "}
                      {request.currentLimit} → {request.requestedLimit}
                    </p>
                    <p className="text-xs text-muted-foreground">{request.reason}</p>
                  </div>
                  <RequestStatusBadge status={request.status} />
                </div>
              ))
            )}
            <Link
              href="/superadmin/quota-requests"
              className="text-sm font-medium text-primary hover:underline"
            >
              Review requests
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Project admins</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {project.users.length === 0 ? (
              <p className="text-sm text-muted-foreground">No admin accounts.</p>
            ) : (
              project.users.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <Badge tone={user.status ? "success" : "neutral"}>
                    {user.status ? "Active" : "Disabled"}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {auditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded.</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 border-b border-border pb-2 text-sm last:border-0"
                >
                  <div>
                    <p className="font-medium">
                      {log.action} · {log.entity}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {log.actor?.name ?? "System"} · {formatDate(log.createdAt)}
                    </p>
                  </div>
                  <Badge tone="outline">{log.entity}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Danger zone</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Suspending immediately blocks tenant access. Archiving hides the
              project but keeps all data.
            </p>
            <div className="flex flex-wrap gap-2">
              <form action={updateProjectStatus}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="status" value="SUSPENDED" />
                <Button type="submit" variant="outline">
                  <PauseCircle className="h-4 w-4" /> Suspend project
                </Button>
              </form>
              <form action={updateProjectStatus}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="status" value="ARCHIVED" />
                <Button type="submit" variant="destructive">
                  <Trash2 className="h-4 w-4" /> Archive project
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
