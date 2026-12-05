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
import { deleteTeacher } from "@/server/actions/people";

export const metadata = { title: "Teachers" };

export default async function TeachersPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const teachers = await prisma.teacher.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teachers"
        description="Teacher accounts, punch codes and subject assignments."
        actions={
          <Link href="/teachers/new">
            <Button>
              <Plus className="h-4 w-4" /> Add teacher
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Teacher</TH>
            <TH>Code</TH>
            <TH>Designation</TH>
            <TH>Mobile</TH>
            <TH>Punch code</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {teachers.length === 0 ? (
            <EmptyRow colSpan={7} message="No teachers yet." />
          ) : (
            teachers.map((teacher) => (
              <TR key={teacher.id}>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-semibold">
                      {teacher.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={teacher.photoUrl} alt="" className="h-8 w-8 object-cover" />
                      ) : (
                        teacher.name.slice(0, 1)
                      )}
                    </span>
                    <span className="font-medium">{teacher.name}</span>
                  </div>
                </TD>
                <TD className="text-muted-foreground">{teacher.code}</TD>
                <TD>{teacher.designation ?? "—"}</TD>
                <TD>{teacher.mobile ?? "—"}</TD>
                <TD>{teacher.punchCode ?? "—"}</TD>
                <TD>
                  <Badge tone={teacher.status ? "success" : "neutral"}>
                    {teacher.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/teachers/${teacher.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteTeacher}
                      hidden={{ id: teacher.id }}
                      confirmText={`Delete ${teacher.name}?`}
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
