import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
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
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Audit log" };

export default async function AuditPage() {
  await requirePlatformAdmin();
  const logs = await prisma.platformAuditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { actor: { select: { name: true, email: true } } },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform audit log"
        description="Every SuperAdmin action that changes projects, packages, subscriptions or invoices."
      />
      <Table>
        <THead>
          <TR>
            <TH>When</TH>
            <TH>Actor</TH>
            <TH>Action</TH>
            <TH>Entity</TH>
            <TH>Details</TH>
          </TR>
        </THead>
        <TBody>
          {logs.length === 0 ? (
            <EmptyRow colSpan={5} message="No audit entries yet." />
          ) : (
            logs.map((log) => (
              <TR key={log.id}>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDateTime(log.createdAt)}
                </TD>
                <TD>
                  <p className="font-medium">{log.actor?.name ?? "System"}</p>
                  <p className="text-xs text-muted-foreground">
                    {log.actor?.email ?? ""}
                  </p>
                </TD>
                <TD>
                  <Badge tone="outline">{log.action}</Badge>
                </TD>
                <TD>
                  {log.entity}
                  {log.entityId ? (
                    <p className="text-xs text-muted-foreground">{log.entityId}</p>
                  ) : null}
                </TD>
                <TD className="max-w-96">
                  <code className="block truncate text-xs text-muted-foreground">
                    {log.meta ? JSON.stringify(log.meta) : "—"}
                  </code>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
