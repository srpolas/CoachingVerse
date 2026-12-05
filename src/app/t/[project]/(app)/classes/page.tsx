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
import { OrderCell } from "@/components/academic/order-cell";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { classTypeLabel } from "@/lib/academic";
import { deleteClass } from "@/server/actions/academic";

export const metadata = { title: "Classes" };

export default async function ClassesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const [canAdd, canEdit, canDelete] = await Promise.all([
    canUser(session, "Classes", "add"),
    canUser(session, "Classes", "edit"),
    canUser(session, "Classes", "delete"),
  ]);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          houses: { where: { deletedAt: null } },
          students: { where: { deletedAt: null } },
          subjects: { where: { deletedAt: null } },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description="Classes group sections, subjects and students. Change the numerical order in place — press Enter or click outside the box to save."
        actions={
          canAdd ? (
            <Link href="/classes/new">
              <Button>
                <Plus className="h-4 w-4" /> Add class
              </Button>
            </Link>
          ) : null
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Sl</TH>
            <TH>Class</TH>
            <TH>Type</TH>
            <TH>Sections</TH>
            <TH>Subjects</TH>
            <TH>Students</TH>
            <TH>Numerical number</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {classes.length === 0 ? (
            <EmptyRow colSpan={9} message="No classes yet." />
          ) : (
            classes.map((cls, index) => (
              <TR key={cls.id}>
                <TD className="text-muted-foreground">{index + 1}</TD>
                <TD className="font-medium">{cls.name}</TD>
                <TD>
                  {cls.classType === "NOT_ASSIGN" ? (
                    <span className="text-muted-foreground">
                      {classTypeLabel(cls.classType)}
                    </span>
                  ) : (
                    <Badge tone="info">{classTypeLabel(cls.classType)}</Badge>
                  )}
                </TD>
                <TD>{cls._count.houses}</TD>
                <TD>{cls._count.subjects}</TD>
                <TD>{cls._count.students}</TD>
                <TD>
                  <OrderCell
                    entity="class"
                    id={cls.id}
                    value={cls.numericalOrder}
                    canEdit={canEdit}
                  />
                </TD>
                <TD>
                  <Badge tone={cls.status ? "success" : "neutral"}>
                    {cls.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    {canEdit ? (
                      <Link
                        href={`/classes/${cls.id}/edit`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Edit
                      </Link>
                    ) : null}
                    {canDelete ? (
                      <ConfirmForm
                        action={deleteClass}
                        hidden={{ id: cls.id }}
                        confirmText={`Delete ${cls.name}? This also hides its sections and subjects.`}
                        variant="ghost"
                      >
                        Delete
                      </ConfirmForm>
                    ) : null}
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
