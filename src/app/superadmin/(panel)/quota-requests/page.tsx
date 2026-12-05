import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import {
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
import { QuotaReviewForm } from "@/components/superadmin/quota-review-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Quota requests" };

export default async function QuotaRequestsPage() {
  await requirePlatformAdmin();
  const [pending, history] = await Promise.all([
    prisma.quotaRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      include: { project: { select: { id: true, name: true, slug: true } } },
    }),
    prisma.quotaRequest.findMany({
      where: { status: { not: "PENDING" } },
      orderBy: { reviewedAt: "desc" },
      take: 50,
      include: {
        project: { select: { id: true, name: true } },
        reviewedBy: { select: { name: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quota requests"
        description="Approve seat increases so project admins can add more students or teachers."
      />

      <div className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Pending ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No pending requests. Project admins can request increases from their
              dashboard.
            </CardContent>
          </Card>
        ) : (
          pending.map((request) => (
            <Card key={request.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>
                      <Link
                        href={`/superadmin/projects/${request.project.id}`}
                        className="hover:underline"
                      >
                        {request.project.name}
                      </Link>
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {request.type === "STUDENTS" ? "Student" : "Teacher"} quota:{" "}
                      {request.currentLimit} → <strong>{request.requestedLimit}</strong>{" "}
                      · requested {formatDate(request.createdAt)}
                    </p>
                  </div>
                  <RequestStatusBadge status={request.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="rounded-xl bg-muted/50 p-3 text-sm">
                  {request.reason}
                </p>
                <QuotaReviewForm requestId={request.id} />
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          History
        </h2>
        <Table>
          <THead>
            <TR>
              <TH>Project</TH>
              <TH>Type</TH>
              <TH>Change</TH>
              <TH>Status</TH>
              <TH>Reviewed</TH>
              <TH>By</TH>
              <TH>Note</TH>
            </TR>
          </THead>
          <TBody>
            {history.length === 0 ? (
              <EmptyRow colSpan={7} message="No reviewed requests yet." />
            ) : (
              history.map((request) => (
                <TR key={request.id}>
                  <TD className="font-medium">{request.project.name}</TD>
                  <TD>{request.type}</TD>
                  <TD>
                    {request.currentLimit} → {request.requestedLimit}
                  </TD>
                  <TD>
                    <RequestStatusBadge status={request.status} />
                  </TD>
                  <TD className="text-muted-foreground">
                    {formatDate(request.reviewedAt)}
                  </TD>
                  <TD className="text-muted-foreground">
                    {request.reviewedBy?.name ?? "—"}
                  </TD>
                  <TD className="max-w-64 truncate text-muted-foreground">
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
