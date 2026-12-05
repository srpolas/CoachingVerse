import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { PlatformAdminForm } from "@/components/superadmin/admin-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { togglePlatformAdmin } from "@/server/actions/platform";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Platform admins" };

export default async function AdminsPage() {
  const session = await requirePlatformAdmin();
  const admins = await prisma.platformAdmin.findMany({
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform admins"
        description="Accounts that can manage projects, packages and invoices."
      />

      <Card>
        <CardHeader>
          <CardTitle>Add a platform admin</CardTitle>
          <p className="text-sm text-muted-foreground">
            Share the temporary password securely; new admins should change it.
          </p>
        </CardHeader>
        <CardContent>
          <PlatformAdminForm />
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Name</TH>
            <TH>Email</TH>
            <TH>Status</TH>
            <TH>Last login</TH>
            <TH>Added</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {admins.length === 0 ? (
            <EmptyRow colSpan={6} message="No platform admins." />
          ) : (
            admins.map((admin) => (
              <TR key={admin.id}>
                <TD className="font-medium">
                  {admin.name}
                  {admin.id === session.sub ? (
                    <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                  ) : null}
                </TD>
                <TD>{admin.email}</TD>
                <TD>
                  <Badge tone={admin.status ? "success" : "neutral"}>
                    {admin.status ? "Active" : "Disabled"}
                  </Badge>
                </TD>
                <TD className="text-muted-foreground">
                  {formatDateTime(admin.lastLoginAt)}
                </TD>
                <TD className="text-muted-foreground">
                  {formatDateTime(admin.createdAt)}
                </TD>
                <TD className="text-right">
                  {admin.id === session.sub ? null : (
                    <form action={togglePlatformAdmin}>
                      <input type="hidden" name="id" value={admin.id} />
                      <input
                        type="hidden"
                        name="status"
                        value={admin.status ? "false" : "true"}
                      />
                      <Button type="submit" variant="outline" size="sm">
                        {admin.status ? "Disable" : "Enable"}
                      </Button>
                    </form>
                  )}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
