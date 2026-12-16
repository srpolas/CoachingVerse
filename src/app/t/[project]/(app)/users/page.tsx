import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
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
import { ConfirmForm } from "@/components/forms/confirm-form";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  backfillPortalAccountsAction,
  disableUser,
} from "@/server/actions/users";
import { deleteUser, resetUserPassword } from "@/server/actions/users";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Users" };

export default async function UsersPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const [users, classes] = await Promise.all([
    prisma.user.findMany({
      where: { projectId: project.id },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const className = new Map(classes.map((cls) => [cls.id, cls.name]));
  const scopeOf = (user: (typeof users)[number]) =>
    Array.isArray(user.allowedClassIds)
      ? (user.allowedClassIds as unknown[]).map(String).map((id) => className.get(id) ?? id)
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users &amp; access"
        description="Portal and staff logins. Students and teachers get an account automatically when their record is created."
        actions={
          <>
            <ConfirmForm
              action={backfillPortalAccountsAction}
              confirmText="Create portal accounts for every student and teacher that does not have one?"
              variant="outline"
            >
              Create missing accounts
            </ConfirmForm>
            <Link href="/users/new">
              <Button>
                <Plus className="h-4 w-4" /> Add user
              </Button>
            </Link>
          </>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>User</TH>
            <TH>Role</TH>
            <TH>Status</TH>
            <TH>Class scope</TH>
            <TH>Last login</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {users.length === 0 ? (
            <EmptyRow colSpan={6} message="No users yet." />
          ) : (
            users.map((user) => (
              <TR key={user.id}>
                <TD>
                  <p className="font-medium">
                    {user.name}
                    {user.id === session.sub ? (
                      <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </TD>
                <TD>
                  <Badge tone="outline">{user.role.replace(/_/g, " ")}</Badge>
                </TD>
                <TD>
                  <Badge tone={user.status ? "success" : "neutral"}>
                    {user.status ? "Active" : "Disabled"}
                  </Badge>
                </TD>
                <TD className="text-xs text-muted-foreground">
                  {scopeOf(user).length > 0 ? scopeOf(user).join(", ") : "Every class"}
                </TD>
                <TD className="text-muted-foreground">
                  {formatDateTime(user.lastLoginAt)}
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/users/${user.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    {user.id === session.sub ? null : (
                      <>
                        <details className="text-xs">
                          <summary className="cursor-pointer text-muted-foreground">
                            Reset password
                          </summary>
                          <div className="mt-2 w-56">
                            <RecordForm
                              action={resetUserPassword}
                              submitLabel="Reset"
                              hidden={{ id: user.id }}
                              fields={[
                                {
                                  name: "password",
                                  label: "New password (blank makes a temporary one)",
                                  type: "text",
                                },
                              ]}
                            />
                          </div>
                        </details>
                        <ConfirmForm
                          action={disableUser}
                          hidden={{ id: user.id }}
                          confirmText={`Disable ${user.email}?`}
                          variant="ghost"
                        >
                          Disable
                        </ConfirmForm>
                        <ConfirmForm
                          action={deleteUser}
                          hidden={{ id: user.id }}
                          confirmText={`Delete ${user.email} entirely? Disable is safer when the account has history.`}
                          variant="ghost"
                        >
                          Delete
                        </ConfirmForm>
                      </>
                    )}
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
