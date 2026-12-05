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
import { deleteSubject } from "@/server/actions/academic";

export const metadata = { title: "Subjects" };

export default async function SubjectsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const subjects = await prisma.subject.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ classId: "asc" }, { name: "asc" }],
    include: {
      class: { select: { name: true } },
      _count: { select: { markingOptions: true, subjectTeachers: true } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects"
        description="Subjects carry assessment components and bound-paper configuration."
        actions={
          <Link href="/subjects/new">
            <Button>
              <Plus className="h-4 w-4" /> Add subject
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Subject</TH>
            <TH>Code</TH>
            <TH>Class</TH>
            <TH>Group</TH>
            <TH>Components</TH>
            <TH>Teachers</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {subjects.length === 0 ? (
            <EmptyRow colSpan={8} message="No subjects yet." />
          ) : (
            subjects.map((subject) => (
              <TR key={subject.id}>
                <TD>
                  <Link
                    href={`/subjects/${subject.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {subject.name}
                  </Link>
                </TD>
                <TD className="text-muted-foreground">{subject.code ?? "—"}</TD>
                <TD>{subject.class.name}</TD>
                <TD>{subject.group.replace("_", " ")}</TD>
                <TD>{subject._count.markingOptions}</TD>
                <TD>{subject._count.subjectTeachers}</TD>
                <TD>
                  <Badge tone={subject.status ? "success" : "neutral"}>
                    {subject.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/subjects/${subject.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Open
                    </Link>
                    <ConfirmForm
                      action={deleteSubject}
                      hidden={{ id: subject.id }}
                      confirmText={`Delete subject ${subject.name}?`}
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
