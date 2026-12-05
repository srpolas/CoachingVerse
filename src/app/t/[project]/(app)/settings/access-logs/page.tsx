import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { clearAccessLogs } from "@/server/actions/settings";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Access logs" };

export default async function AccessLogsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const slug = (await params).project;
  const { q = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Settings", "edit");

  const logs = await prisma.userAccessLog.findMany({
    where: {
      projectId: project.id,
      ...(q
        ? {
            user: {
              OR: [
                { email: { contains: q, mode: "insensitive" } },
                { name: { contains: q, mode: "insensitive" } },
              ],
            },
          }
        : {}),
    },
    include: {
      user: { select: { name: true, email: true, role: true } },
    },
    orderBy: { loginTime: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Access logs"
        description="Every successful sign-in, newest first."
      />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Search by name or email"
          className="w-72"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {canEdit ? (
          <ConfirmForm
            action={clearAccessLogs}
            confirmText="Delete all sign-in history for this tenant?"
            variant="ghost"
            className="ml-auto"
          >
            Clear logs
          </ConfirmForm>
        ) : null}
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Signed in</TH>
            <TH>User</TH>
            <TH>Role</TH>
            <TH>IP address</TH>
            <TH>Device</TH>
          </TR>
        </THead>
        <TBody>
          {logs.length === 0 ? (
            <EmptyRow colSpan={5} message="No sign-ins recorded yet." />
          ) : (
            logs.map((log) => (
              <TR key={log.id}>
                <TD className="whitespace-nowrap">
                  {formatDateTime(log.loginTime)}
                </TD>
                <TD>
                  <p className="font-medium">{log.user.name}</p>
                  <p className="text-xs text-muted-foreground">{log.user.email}</p>
                </TD>
                <TD>{log.user.role.replace(/_/g, " ")}</TD>
                <TD className="font-mono text-xs">{log.ip ?? "—"}</TD>
                <TD className="max-w-xs truncate text-xs text-muted-foreground">
                  {log.userAgent ?? "—"}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
