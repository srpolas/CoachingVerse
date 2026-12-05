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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteStaff } from "@/server/actions/people";

export const metadata = { title: "Staffs" };

export default async function StaffPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const staff = await prisma.staff.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staffs"
        description="Non-teaching staff records and attendance."
        actions={
          <Link href="/staff/new">
            <Button>
              <Plus className="h-4 w-4" /> Add staff
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Staff</TH>
            <TH>Code</TH>
            <TH>Designation</TH>
            <TH>Mobile</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {staff.length === 0 ? (
            <EmptyRow colSpan={6} message="No staff records yet." />
          ) : (
            staff.map((member) => (
              <TR key={member.id}>
                <TD className="font-medium">{member.name}</TD>
                <TD className="text-muted-foreground">{member.code}</TD>
                <TD>{member.designation ?? "—"}</TD>
                <TD>{member.mobile ?? "—"}</TD>
                <TD>
                  <Badge tone={member.status ? "success" : "neutral"}>
                    {member.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/staff/${member.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteStaff}
                      hidden={{ id: member.id }}
                      confirmText={`Delete ${member.name}?`}
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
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
