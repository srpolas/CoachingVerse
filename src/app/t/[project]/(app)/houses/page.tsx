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
import { deleteHouse, setAcademicStatus } from "@/server/actions/academic";

export const metadata = { title: "Sections" };

export default async function HousesPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string }>;
}) {
  const slug = (await params).project;
  const { classId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const [canAdd, canEdit, canDelete] = await Promise.all([
    canUser(session, "Classes", "add"),
    canUser(session, "Classes", "edit"),
    canUser(session, "Classes", "delete"),
  ]);

  const [classes, houses] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.house.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      orderBy: [
        { class: { numericalOrder: "asc" } },
        { order: "asc" },
        { name: "asc" },
      ],
      include: {
        class: { select: { name: true } },
        teacher: { select: { name: true } },
        _count: { select: { students: { where: { deletedAt: null } } } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sections"
        description="Sections belong to a class and hold students. Change the numerical order in place — press Enter or click outside the box to save."
        actions={
          canAdd ? (
            <Link href="/houses/new">
              <Button>
                <Plus className="h-4 w-4" /> Add section
              </Button>
            </Link>
          ) : null
        }
      />
      <form method="get" className="flex items-center gap-2">
        <select
          name="classId"
          defaultValue={classId}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          aria-label="Filter by class"
        >
          <option value="">All classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <Table>
        <THead>
          <TR>
            <TH>Sl</TH>
            <TH>Code</TH>
            <TH>Name</TH>
            <TH>Class</TH>
            <TH>Numerical number</TH>
            <TH>In-charge</TH>
            <TH>Shift</TH>
            <TH>Students</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {houses.length === 0 ? (
            <EmptyRow colSpan={10} message="No sections yet." />
          ) : (
            houses.map((house, index) => (
              <TR key={house.id}>
                <TD className="text-muted-foreground">{index + 1}</TD>
                <TD className="font-medium">{house.code}</TD>
                <TD>
                  {house.name}
                  {house.nickName ? (
                    <span className="ml-2 text-xs text-muted-foreground">
                      “{house.nickName}”
                    </span>
                  ) : null}
                </TD>
                <TD>{house.class.name}</TD>
                <TD>
                  <OrderCell
                    entity="house"
                    id={house.id}
                    value={house.order}
                    canEdit={canEdit}
                  />
                </TD>
                <TD>{house.teacher?.name ?? "—"}</TD>
                <TD>
                  {house.shift === "MORNING"
                    ? "Morning"
                    : house.shift === "EVENING"
                      ? "Evening"
                      : "Day"}
                </TD>
                <TD>{house._count.students}</TD>
                <TD>
                  <Badge tone={house.status ? "success" : "neutral"}>
                    {house.status ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    {canEdit ? (
                      <>
                        <ConfirmForm
                          action={setAcademicStatus}
                          hidden={{
                            entity: "house",
                            id: house.id,
                            status: house.status ? "false" : "true",
                          }}
                          variant="ghost"
                          title={house.status ? "Deactivate" : "Activate"}
                        >
                          {house.status ? "Deactivate" : "Activate"}
                        </ConfirmForm>
                        <Link
                          href={`/houses/${house.id}/edit`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Edit
                        </Link>
                      </>
                    ) : null}
                    {canDelete ? (
                      <ConfirmForm
                        action={deleteHouse}
                        hidden={{ id: house.id }}
                        confirmText={`Delete section ${house.name}?`}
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
