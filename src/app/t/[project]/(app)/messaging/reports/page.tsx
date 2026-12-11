import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Message delivery report" };

const STATUS_TONE: Record<string, "success" | "danger" | "warning"> = {
  SENT: "success",
  FAILED: "danger",
  QUEUED: "warning",
};

export default async function MessagingReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ status?: string; category?: string }>;
}) {
  const { project: slug } = await params;
  const { status = "", category = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const logs = await prisma.messageLog.findMany({
    where: {
      projectId: project.id,
      ...(status ? { status: status as never } : {}),
      ...(category ? { category: { startsWith: category } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  // The log keeps the student by id; read the names in one query.
  const studentNames = new Map(
    (
      await prisma.student.findMany({
        where: {
          projectId: project.id,
          id: {
            in: logs
              .map((log) => log.studentId)
              .filter((id): id is string => Boolean(id)),
          },
        },
        select: { id: true, name: true },
      })
    ).map((student) => [student.id, student.name]),
  );
  const categories = await prisma.messageLog.findMany({
    where: { projectId: project.id, category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });

  const counts = logs.reduce(
    (acc, row) => {
      acc[row.status] = (acc[row.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Message delivery"
        description="What was sent, to whom and whether the gateway accepted it."
        actions={
          <Link href="/messaging">
            <Button variant="outline">Back to messaging</Button>
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Status
            <Select name="status" defaultValue={status} className="w-36">
              <option value="">All</option>
              <option value="SENT">Sent</option>
              <option value="FAILED">Failed</option>
              <option value="QUEUED">Queued</option>
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Kind
            <Select name="category" defaultValue={category} className="w-52">
              <option value="">Every kind</option>
              {categories.map((row) => (
                <option key={row.category} value={row.category!}>
                  {row.category}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="outline">
            Filter
          </Button>
        </form>
        <span className="text-sm text-muted-foreground">
          {counts.SENT ?? 0} sent · {counts.FAILED ?? 0} failed ·{" "}
          {counts.QUEUED ?? 0} queued
        </span>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>When</TH>
            <TH>To</TH>
            <TH>Kind</TH>
            <TH>Message</TH>
            <TH>Status</TH>
            <TH>Reference / error</TH>
          </TR>
        </THead>
        <TBody>
          {logs.length === 0 ? (
            <EmptyRow colSpan={6} message="No message matches this filter." />
          ) : (
            logs.map((log) => (
              <TR key={log.id}>
                <TD className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDateTime(log.createdAt)}
                </TD>
                <TD>
                  <p className="font-medium">{log.recipientName ?? log.recipient}</p>
                  <p className="text-xs text-muted-foreground">
                    {log.studentId ? `${studentNames.get(log.studentId) ?? "Student"} · ` : ""}
                    {log.recipient}
                  </p>
                </TD>
                <TD className="text-xs">{log.category ?? "Manual"}</TD>
                <TD className="max-w-72 truncate text-xs">{log.body}</TD>
                <TD>
                  <Badge tone={STATUS_TONE[log.status] ?? "warning"}>{log.status}</Badge>
                </TD>
                <TD className="max-w-56 truncate text-xs text-muted-foreground">
                  {log.reference ?? log.error ?? "—"}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
