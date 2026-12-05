import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { applyLeave } from "@/server/actions/leaves";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My leaves" };
export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-rose-100 text-rose-800",
};

export default async function PortalLeavesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT", "TEACHER"]);

  const leaves = await prisma.leaveApplication.findMany({
    where: { projectId: project.id, userId: session.sub },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My leaves"
        description="Apply for leave and follow your requests."
      />

      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Apply for leave</h2>
        <RecordForm
          action={applyLeave}
          submitLabel="Submit application"
          fields={[
            { name: "startDate", label: "From", type: "date", required: true },
            { name: "endDate", label: "To", type: "date", required: true },
            {
              name: "reason",
              label: "Reason",
              type: "textarea",
              required: true,
              fullWidth: true,
            },
          ]}
        />
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>From</TH>
            <TH>To</TH>
            <TH>Reason</TH>
            <TH>Status</TH>
            <TH>Note</TH>
          </TR>
        </THead>
        <TBody>
          {leaves.length === 0 ? (
            <EmptyRow colSpan={5} message="You have not applied for leave yet." />
          ) : (
            leaves.map((leave) => (
              <TR key={leave.id}>
                <TD>{formatDate(leave.startDate)}</TD>
                <TD>{formatDate(leave.endDate)}</TD>
                <TD className="max-w-xs whitespace-normal text-xs">
                  {leave.reason}
                </TD>
                <TD>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      STATUS_STYLE[leave.status] ?? "bg-muted"
                    }`}
                  >
                    {leave.status}
                  </span>
                </TD>
                <TD className="text-xs text-muted-foreground">
                  {leave.reviewNote ?? "—"}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
