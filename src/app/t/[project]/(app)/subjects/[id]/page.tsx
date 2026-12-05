import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ComponentsEditor } from "@/components/academic/components-editor";
import { SubjectTeachersForm } from "@/components/academic/subject-teachers-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { recordedMarksByComponent } from "@/lib/academic-marks";
import { groupLabel, subjectGroups } from "@/lib/academic";
import { money } from "@/lib/utils";

export default async function SubjectDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Subjects", "edit");

  const [subject, teachers, recorded] = await Promise.all([
    prisma.subject.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
      include: {
        class: true,
        bindSubject: { select: { id: true, name: true } },
        markingOptions: { orderBy: { order: "asc" } },
        subjectTeachers: { include: { teacher: true } },
        assignments: {
          include: { house: true, class: true },
        },
      },
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      orderBy: { name: "asc" },
    }),
    recordedMarksByComponent(project.id, id),
  ]);
  if (!subject) notFound();

  const groups = subjectGroups(subject);

  return (
    <div className="space-y-6">
      <PageHeader
        title={subject.name}
        description={`${subject.code ? `${subject.code} · ` : ""}${subject.class.name} · order ${subject.numericalOrder}`}
        actions={
          canEdit ? (
            <Link href={`/subjects/${subject.id}/edit`}>
              <Button variant="outline">
                <Pencil className="h-4 w-4" /> Edit subject
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={subject.status ? "success" : "neutral"}>
          {subject.status ? "Active" : "Inactive"}
        </Badge>
        {groups[0] === "COMMON" ? (
          <Badge tone="outline">All groups</Badge>
        ) : (
          groups.map((group) => (
            <Badge key={group} tone="info">
              {groupLabel(group)}
            </Badge>
          ))
        )}
        {subject.bindSubject ? (
          <Badge tone="info">Paired with {subject.bindSubject.name}</Badge>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Assessment components</CardTitle>
              <p className="text-sm text-muted-foreground">
                Raw marks are converted to the subject total. Individual passing
                uses each component&apos;s pass mark. An inactive component is
                skipped when the subject is added to a new exam.
              </p>
            </CardHeader>
            <CardContent>
              <ComponentsEditor
                subjectId={subject.id}
                recorded={recorded}
                initial={subject.markingOptions.map((option) => ({
                  key: option.componentKey,
                  label: option.label,
                  total: money(option.totalMark),
                  pass: money(option.passMark),
                  convertTo:
                    option.convertTo == null ? null : money(option.convertTo),
                  convertPass:
                    option.convertPass == null ? null : money(option.convertPass),
                  includeClassTest: option.includeClassTest,
                  active: option.status,
                }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Teachers in charge</CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <SubjectTeachersForm
                  subjectId={subject.id}
                  teachers={teachers.map((teacher) => ({
                    id: teacher.id,
                    name: teacher.name,
                    code: teacher.code,
                  }))}
                  selectedIds={subject.subjectTeachers.map((st) => st.teacherId)}
                />
              ) : (
                <p className="text-sm">
                  {subject.subjectTeachers
                    .map((st) => st.teacher.name)
                    .join(", ") || "No teachers assigned."}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Class" value={subject.class.name} />
              <Row label="Code" value={subject.code ?? "—"} />
              <Row
                label="Group(s)"
                value={
                  groups[0] === "COMMON"
                    ? "All groups"
                    : groups.map(groupLabel).join(", ")
                }
              />
              <Row label="Numerical order" value={String(subject.numericalOrder)} />
              <Row
                label="Paired subject"
                value={subject.bindSubject?.name ?? "—"}
              />
              <Row
                label="Improvement fee"
                value={`৳ ${money(subject.improveAmount).toFixed(2)}`}
              />
              <Row label="Status" value={subject.status ? "Active" : "Inactive"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Assignments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {subject.assignments.length === 0 ? (
                <p className="text-muted-foreground">No class/section assignments.</p>
              ) : (
                subject.assignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className="rounded-lg border border-border p-2"
                  >
                    <p className="font-medium">{assignment.class.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {assignment.house
                        ? assignment.house.name
                        : "All sections"}
                      {assignment.group ? ` · ${assignment.group}` : ""}
                    </p>
                  </div>
                ))
              )}
              <Link
                href="/subject-assignments"
                className="inline-block text-sm font-medium text-primary hover:underline"
              >
                Manage assignments
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
