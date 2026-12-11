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
import { deleteCommitteeMember } from "@/server/actions/people";
import { toDateInputValue } from "@/lib/utils";

export const metadata = { title: "Committee" };

export default async function CommitteePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const members = await prisma.committeeMember.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Committee members"
        description="Governing body and committee records."
        actions={
          <Link href="/committee/new">
            <Button>
              <Plus className="h-4 w-4" /> Add member
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Member</TH>
            <TH>Code</TH>
            <TH>Designation</TH>
            <TH>Mobile</TH>
            <TH>End date</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {members.length === 0 ? (
            <EmptyRow colSpan={7} message="No committee members yet." />
          ) : (
            members.map((member) => (
              <TR key={member.id}>
                <TD className="font-medium">{member.name}</TD>
                <TD className="text-muted-foreground">{member.code}</TD>
                <TD>{member.designation ?? "—"}</TD>
                <TD>{member.mobile ?? "—"}</TD>
                <TD className="text-muted-foreground">
                  {member.endDate
                    ? toDateInputValue(member.endDate)
                    : "—"}
                </TD>
                <TD>
                  <Badge tone={member.status ? "success" : "neutral"}>
                    {member.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/committee/${member.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteCommitteeMember}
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
