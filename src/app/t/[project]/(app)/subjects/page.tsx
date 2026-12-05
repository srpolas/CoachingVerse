import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Copy, Plus } from "lucide-react";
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
import { groupLabel, subjectGroups } from "@/lib/academic";
import { money } from "@/lib/utils";
import {
  deleteSubject,
  setAcademicStatus,
} from "@/server/actions/academic";

export const metadata = { title: "Subjects" };

export default async function SubjectsPage({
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
    canUser(session, "Subjects", "add"),
    canUser(session, "Subjects", "edit"),
    canUser(session, "Subjects", "delete"),
  ]);

  const [classes, subjects] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { subjects: { where: { deletedAt: null } } } },
      },
    }),
    prisma.subject.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        bindSubject: { select: { name: true } },
        markingOptions: { orderBy: { order: "asc" } },
        subjectTeachers: { include: { teacher: { select: { name: true } } } },
      },
    }),
  ]);

  // Subjects follow their class's numerical order, then their own.
  const classRank = new Map(classes.map((cls, index) => [cls.id, index]));
  subjects.sort(
    (a, b) =>
      (classRank.get(a.classId) ?? 0) - (classRank.get(b.classId) ?? 0) ||
      a.numericalOrder - b.numericalOrder ||
      a.name.localeCompare(b.name),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects"
        description="Subjects carry assessment components, bound papers and their teachers. Change the numerical order in place — press Enter or click outside the box to save."
        actions={
          <>
            {canAdd ? (
              <Link href="/subjects/clone">
                <Button variant="outline">
                  <Copy className="h-4 w-4" /> Clone subjects
                </Button>
              </Link>
            ) : null}
            {canAdd ? (
              <Link href={`/subjects/new${classId ? `?classId=${classId}` : ""}`}>
                <Button>
                  <Plus className="h-4 w-4" /> Add subject
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <select
          name="classId"
          defaultValue={classId}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          aria-label="Filter by class"
        >
          <option value="">All classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name} ({cls._count.subjects} subject
              {cls._count.subjects === 1 ? "" : "s"})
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
            <TH>Subject</TH>
            <TH>Order</TH>
            {classId ? null : <TH>Class</TH>}
            <TH>Components</TH>
            <TH>Paired with</TH>
            <TH>Teachers</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {subjects.length === 0 ? (
            <EmptyRow colSpan={classId ? 9 : 10} message="No subjects yet." />
          ) : (
            subjects.map((subject, index) => {
              const groups = subjectGroups(subject);
              return (
                <TR key={subject.id}>
                  <TD className="text-muted-foreground">{index + 1}</TD>
                  <TD className="whitespace-nowrap font-medium">
                    {subject.code ?? "—"}
                  </TD>
                  <TD>
                    <Link
                      href={`/subjects/${subject.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {subject.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {Number(subject.improveAmount) > 0 ? (
                        <Badge tone="success">
                          ৳ {money(subject.improveAmount).toFixed(2)}
                        </Badge>
                      ) : null}
                      {groups[0] !== "COMMON"
                        ? groups.map((group) => (
                            <Badge
                              key={group}
                              tone={
                                group === "SCIENCE"
                                  ? "info"
                                  : group === "HUMANITIES"
                                    ? "warning"
                                    : "success"
                              }
                            >
                              {groupLabel(group)}
                            </Badge>
                          ))
                        : null}
                    </div>
                  </TD>
                  <TD>
                    <OrderCell
                      entity="subject"
                      id={subject.id}
                      value={subject.numericalOrder}
                      canEdit={canEdit}
                    />
                  </TD>
                  {classId ? null : (
                    <TD className="whitespace-nowrap">{subject.class.name}</TD>
                  )}
                  <TD>
                    {subject.markingOptions.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {subject.markingOptions.map((option) => (
                          <Badge
                            key={option.id}
                            tone={option.status ? "info" : "neutral"}
                            title={`${option.label}${option.includeClassTest ? " · includes class test" : ""}${option.status ? "" : " · inactive"}`}
                          >
                            {option.componentKey}
                            {option.includeClassTest ? (
                              <CheckCircle2 className="ml-1 h-3 w-3" />
                            ) : null}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TD>
                  <TD>
                    {subject.bindSubject ? (
                      <Badge tone="info">{subject.bindSubject.name}</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TD>
                  <TD className="text-xs text-muted-foreground">
                    {subject.subjectTeachers
                      .map((row) => row.teacher.name)
                      .join(", ") || "—"}
                  </TD>
                  <TD className="whitespace-nowrap">
                    <Badge tone={subject.status ? "success" : "neutral"}>
                      {subject.status ? "Active" : "Inactive"}
                    </Badge>
                  </TD>
                  <TD>
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                      {canEdit ? (
                        <>
                          <ConfirmForm
                            action={setAcademicStatus}
                            hidden={{
                              entity: "subject",
                              id: subject.id,
                              status: subject.status ? "false" : "true",
                            }}
                            variant="ghost"
                            title={subject.status ? "Deactivate" : "Activate"}
                          >
                            {subject.status ? "Deactivate" : "Activate"}
                          </ConfirmForm>
                          <Link
                            href={`/subjects/${subject.id}/edit`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            Edit
                          </Link>
                        </>
                      ) : null}
                      {canDelete ? (
                        <ConfirmForm
                          action={deleteSubject}
                          hidden={{ id: subject.id }}
                          confirmText={`Delete subject ${subject.name}?`}
                          variant="ghost"
                        >
                          Delete
                        </ConfirmForm>
                      ) : null}
                    </div>
                  </TD>
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
