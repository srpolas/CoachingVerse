import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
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
import { restoreRecord } from "@/server/actions/settings";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Deleted data" };
export const dynamic = "force-dynamic";

type DeletedRow = { id: string; name: string; code?: string | null; deletedAt: Date | null };

export default async function DeletedDataPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const can = {
    Student: await canUser(session, "Students", "edit"),
    Teacher: await canUser(session, "Teachers", "edit"),
    Staff: await canUser(session, "Staffs", "edit"),
    CommitteeMember: await canUser(session, "Committee", "edit"),
    Class: await canUser(session, "Classes", "edit"),
    Subject: await canUser(session, "Subjects", "edit"),
  };

  const where = { projectId: project.id, deletedAt: { not: null } };
  const [students, teachers, staffs, committee, classes, subjects] =
    await Promise.all([
      prisma.student.findMany({
        where,
        select: { id: true, name: true, code: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
      prisma.teacher.findMany({
        where,
        select: { id: true, name: true, code: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
      prisma.staff.findMany({
        where,
        select: { id: true, name: true, code: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
      prisma.committeeMember.findMany({
        where,
        select: { id: true, name: true, code: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
      prisma.class.findMany({
        where,
        select: { id: true, name: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
      prisma.subject.findMany({
        where,
        select: { id: true, name: true, code: true, deletedAt: true },
        orderBy: { deletedAt: "desc" },
        take: 100,
      }),
    ]);

  const sections: Array<{
    entity: keyof typeof can;
    title: string;
    rows: DeletedRow[];
  }> = [
    { entity: "Student", title: "Students", rows: students },
    { entity: "Teacher", title: "Teachers", rows: teachers },
    { entity: "Staff", title: "Staff", rows: staffs },
    { entity: "CommitteeMember", title: "Committee members", rows: committee },
    { entity: "Class", title: "Classes", rows: classes },
    { entity: "Subject", title: "Subjects", rows: subjects },
  ];

  const total = sections.reduce((sum, section) => sum + section.rows.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deleted data"
        description="Soft-deleted records can be restored. This does not undo hard-deleted exam marks."
      />

      {total === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Nothing is in the recycle bin.
        </Card>
      ) : null}

      {sections.map((section) =>
        section.rows.length === 0 ? null : (
          <section key={section.entity} className="space-y-2">
            <h2 className="text-sm font-semibold">{section.title}</h2>
            <Table>
              <THead>
                <TR>
                  <TH>Name</TH>
                  <TH>Code</TH>
                  <TH>Deleted</TH>
                  {can[section.entity] ? <TH /> : null}
                </TR>
              </THead>
              <TBody>
                {section.rows.map((row) => (
                  <TR key={row.id}>
                    <TD className="font-medium">{row.name}</TD>
                    <TD>{row.code ?? "—"}</TD>
                    <TD>
                      {row.deletedAt ? formatDateTime(row.deletedAt) : "—"}
                    </TD>
                    {can[section.entity] ? (
                      <TD className="text-right">
                        <ConfirmForm
                          action={restoreRecord}
                          hidden={{ entity: section.entity, id: row.id }}
                          confirmText={`Restore ${row.name}?`}
                          variant="outline"
                        >
                          Restore
                        </ConfirmForm>
                      </TD>
                    ) : null}
                  </TR>
                ))}
              </TBody>
            </Table>
          </section>
        ),
      )}
    </div>
  );
}
