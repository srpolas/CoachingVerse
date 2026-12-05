import { notFound } from "next/navigation";
import { PageHeader, ProgressBar } from "@/components/ui/layout";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
import { RequestStatusBadge } from "@/components/superadmin/badges";
import { QuotaRequestForm } from "@/components/settings/quota-request-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { getQuotaUsage } from "@/lib/quota";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Subscription & quotas" };

export default async function BillingSettingsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [usage, subscription, requests] = await Promise.all([
    getQuotaUsage(project.id),
    prisma.subscription.findFirst({
      where: { projectId: project.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      include: { package: true },
    }),
    prisma.quotaRequest.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const studentPct =
    usage.studentQuota > 0
      ? Math.round((usage.students / usage.studentQuota) * 100)
      : 0;
  const teacherPct =
    usage.teacherQuota > 0
      ? Math.round((usage.teachers / usage.teacherQuota) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & quotas"
        description="Seats sold by the platform. Request an increase when you are near a limit."
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Current plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {subscription ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{subscription.package.name}</Badge>
                  <Badge tone="outline">{subscription.billingCycle}</Badge>
                  <Badge tone="outline">
                    {formatDate(subscription.currentPeriodStart)} –{" "}
                    {formatDate(subscription.currentPeriodEnd)}
                  </Badge>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium">Student seats</p>
                    <ProgressBar
                      value={usage.students}
                      max={usage.studentQuota}
                      tone={studentPct >= 95 ? "danger" : studentPct >= 80 ? "warning" : "ok"}
                    />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium">Teacher seats</p>
                    <ProgressBar
                      value={usage.teachers}
                      max={usage.teacherQuota}
                      tone={teacherPct >= 95 ? "danger" : teacherPct >= 80 ? "warning" : "ok"}
                    />
                  </div>
                </div>
                <div className="grid gap-2 rounded-xl bg-muted/50 p-3 text-sm sm:grid-cols-2">
                  <p>
                    Included students:{" "}
                    <strong>{subscription.package.includedStudents}</strong>
                  </p>
                  <p>
                    Included teachers:{" "}
                    <strong>{subscription.package.includedTeachers}</strong>
                  </p>
                  <p>
                    Extra student price:{" "}
                    <strong>{money(subscription.package.extraStudentPrice).toFixed(2)}</strong>
                  </p>
                  <p>
                    Extra teacher price:{" "}
                    <strong>{money(subscription.package.extraTeacherPrice).toFixed(2)}</strong>
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Invoices are issued by the platform SuperAdmin. Contact them for
                  billing questions.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No active subscription.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Request more seats</CardTitle>
          </CardHeader>
          <CardContent>
            <QuotaRequestForm
              studentQuota={usage.studentQuota}
              teacherQuota={usage.teacherQuota}
            />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Request history
        </h2>
        <Table>
          <THead>
            <TR>
              <TH>Type</TH>
              <TH>Change</TH>
              <TH>Reason</TH>
              <TH>Status</TH>
              <TH>Requested</TH>
              <TH>Review note</TH>
            </TR>
          </THead>
          <TBody>
            {requests.length === 0 ? (
              <EmptyRow colSpan={6} message="No quota requests yet." />
            ) : (
              requests.map((request) => (
                <TR key={request.id}>
                  <TD>{request.type}</TD>
                  <TD>
                    {request.currentLimit} → {request.requestedLimit}
                  </TD>
                  <TD className="max-w-64 truncate">{request.reason}</TD>
                  <TD>
                    <RequestStatusBadge status={request.status} />
                  </TD>
                  <TD className="text-muted-foreground">
                    {formatDate(request.createdAt)}
                  </TD>
                  <TD className="text-muted-foreground">
                    {request.reviewNote ?? "—"}
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </div>
    </div>
  );
}
