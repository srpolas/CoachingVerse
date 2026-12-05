import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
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
import {
  canUser,
  requireTenantSession,
} from "@/lib/auth/guards";
import { applyLeave, reviewLeaveForm } from "@/server/actions/leaves";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Leaves" };

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-rose-100 text-rose-800",
};

function daysBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export default async function LeavesPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const slug = (await params).project;
  const { status = "PENDING" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canApply = await canUser(session, "Leaves", "add");
  const canReview = await canUser(session, "Leaves", "edit");

  const leaves = await prisma.leaveApplication.findMany({
    where: {
      projectId: project.id,
      ...(status !== "ALL" ? { status: status as "PENDING" | "APPROVED" | "REJECTED" } : {}),
    },
    include: {
      user: { select: { name: true, role: true } },
      teacher: { select: { name: true } },
      student: { select: { name: true, code: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leaves"
        description="Apply for leave and review staff and student requests."
      />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <Select name="status" defaultValue={status} className="w-48">
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="ALL">All</option>
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      {canApply || session.role === "STUDENT" || session.role === "TEACHER" ? (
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
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Applicant</TH>
            <TH>Role</TH>
            <TH>From</TH>
            <TH>To</TH>
            <TH>Days</TH>
            <TH>Reason</TH>
            <TH>Status</TH>
            {canReview && status === "PENDING" ? <TH>Decision</TH> : null}
          </TR>
        </THead>
        <TBody>
          {leaves.length === 0 ? (
            <EmptyRow
              colSpan={canReview && status === "PENDING" ? 8 : 7}
              message="No leave applications in this view."
            />
          ) : (
            leaves.map((leave) => {
              const applicant =
                leave.teacher?.name ??
                leave.student?.name ??
                leave.user.name;
              const role = leave.teacherId
                ? "Teacher"
                : leave.studentId
                  ? "Student"
                  : (leave.user.role ?? "—");
              const days = daysBetween(leave.startDate, leave.endDate);
              return (
                <TR key={leave.id}>
                  <TD>
                    <p className="font-medium">{applicant}</p>
                    {leave.student?.code ? (
                      <p className="text-xs text-muted-foreground">
                        {leave.student.code}
                      </p>
                    ) : null}
                  </TD>
                  <TD>{role}</TD>
                  <TD>{formatDate(leave.startDate)}</TD>
                  <TD>{formatDate(leave.endDate)}</TD>
                  <TD>{days}</TD>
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
                    {leave.reviewNote ? (
                      <p className="mt-1 max-w-[16rem] text-xs text-muted-foreground">
                        {leave.reviewNote}
                      </p>
                    ) : null}
                  </TD>
                  {canReview && status === "PENDING" ? (
                    <TD>
                      <div className="flex flex-col gap-1">
                        {["APPROVED", "REJECTED"].map((decision) => (
                          <form
                            key={decision}
                            action={reviewLeaveForm}
                            className="flex items-center gap-1"
                          >
                            <input type="hidden" name="id" value={leave.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={decision}
                            />
                            <input
                              name="reviewNote"
                              placeholder="Note (optional)"
                              className="h-8 w-36 rounded-md border border-input bg-background px-2 text-xs"
                            />
                            <Button
                              type="submit"
                              size="sm"
                              variant={
                                decision === "APPROVED" ? "outline" : "ghost"
                              }
                              disabled={leave.userId === session.sub}
                            >
                              {decision === "APPROVED" ? "Approve" : "Reject"}
                            </Button>
                          </form>
                        ))}
                      </div>
                    </TD>
                  ) : null}
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
