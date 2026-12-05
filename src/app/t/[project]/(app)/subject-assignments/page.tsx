import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { groupLabel } from "@/lib/academic";
import {
  deleteAssignment,
  saveAssignment,
} from "@/server/actions/academic";

export const metadata = { title: "Subject assignments" };

export default async function SubjectAssignmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; subjectId?: string }>;
}) {
  const slug = (await params).project;
  const { classId = "", subjectId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const [canAdd, canDelete] = await Promise.all([
    canUser(session, "Subjects", "add"),
    canUser(session, "Subjects", "delete"),
  ]);

  const [assignments, classes, subjects, houses] = await Promise.all([
    prisma.subjectAssignment.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      include: {
        class: { select: { name: true } },
        subject: { select: { name: true } },
        house: { select: { name: true } },
      },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      include: { class: { select: { id: true, name: true } } },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  // Roster: every student who takes the chosen subject in the chosen class.
  const rosterSubject = subjects.find((subject) => subject.id === subjectId);
  const roster = rosterSubject
    ? await prisma.student.findMany({
        where: {
          projectId: project.id,
          classId: rosterSubject.classId,
          deletedAt: null,
          status: "ACTIVE",
          subjects: { some: { subjectId: rosterSubject.id } },
        },
        include: {
          house: { select: { name: true, order: true } },
          subjects: { where: { subjectId: rosterSubject.id } },
        },
        orderBy: [{ house: { order: "asc" } }, { roll: "asc" }],
      })
    : [];
  const rosterClassId = rosterSubject?.classId ?? classId;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subject assignments"
        description="Decide which subjects are offered per class, section and group, and see which students take a subject."
      />

      {canAdd ? (
        <Card>
          <CardHeader>
            <CardTitle>Assign a subject</CardTitle>
          </CardHeader>
          <CardContent>
            <RecordForm
              action={saveAssignment}
              submitLabel="Assign subject"
              fields={[
                {
                  name: "classId",
                  label: "Class",
                  type: "select",
                  required: true,
                  defaultValue: classId,
                  options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
                },
                {
                  name: "subjectId",
                  label: "Subject",
                  type: "select",
                  required: true,
                  options: subjects
                    .filter((subject) => !classId || subject.classId === classId)
                    .map((subject) => ({
                      value: subject.id,
                      label: `${subject.class.name} — ${subject.name}`,
                    })),
                },
                {
                  name: "houseId",
                  label: "Section",
                  type: "select",
                  options: [
                    { value: "", label: "All sections" },
                    ...houses
                      .filter((house) => !classId || house.classId === classId)
                      .map((house) => ({
                        value: house.id,
                        label: `${house.class.name} — ${house.name}`,
                      })),
                  ],
                },
                {
                  name: "group",
                  label: "Group",
                  type: "select",
                  options: [
                    { value: "", label: "Any group" },
                    { value: "COMMON", label: "Common" },
                    { value: "SCIENCE", label: "Science" },
                    { value: "HUMANITIES", label: "Humanities" },
                    { value: "BUSINESS_STUDIES", label: "Business studies" },
                  ],
                },
              ]}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Students by subject</CardTitle>
          <p className="text-sm text-muted-foreground">
            Pick a class and a subject to list the students who take it and how
            it counts for them.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" className="grid gap-3 sm:grid-cols-3">
            <select
              name="classId"
              defaultValue={rosterClassId}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label="Class"
            >
              <option value="">Select class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
            <select
              name="subjectId"
              defaultValue={subjectId}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label="Subject"
            >
              <option value="">Select subject</option>
              {classes.map((cls) => {
                const owned = subjects.filter(
                  (subject) => subject.classId === cls.id,
                );
                if (owned.length === 0) return null;
                return (
                  <optgroup key={cls.id} label={cls.name}>
                    {owned.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.code ? `${subject.code} — ` : ""}
                        {subject.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            <div>
              <Button type="submit" variant="outline">
                Load students
              </Button>
            </div>
          </form>

          {!rosterSubject ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Choose a subject to load its students.
            </p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Sl</TH>
                  <TH>Student ID</TH>
                  <TH>Student</TH>
                  <TH>Father</TH>
                  <TH>Guardian mobile</TH>
                  <TH>Section</TH>
                  <TH>Roll</TH>
                  <TH>Group</TH>
                  <TH>Subject</TH>
                  <TH>Assignment type</TH>
                </TR>
              </THead>
              <TBody>
                {roster.length === 0 ? (
                  <EmptyRow
                    colSpan={10}
                    message={`No active student of ${rosterSubject.class.name} takes ${rosterSubject.name} yet.`}
                  />
                ) : (
                  roster.map((student, index) => (
                    <TR key={student.id}>
                      <TD className="text-muted-foreground">{index + 1}</TD>
                      <TD className="font-medium">{student.code}</TD>
                      <TD>{student.name}</TD>
                      <TD className="text-xs">{student.fatherName || "-"}</TD>
                      <TD className="text-xs">{student.guardianMobile || "-"}</TD>
                      <TD>{student.house?.name ?? "—"}</TD>
                      <TD className="tabular-nums">{student.roll}</TD>
                      <TD>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                          {groupLabel(student.group)}
                        </span>
                      </TD>
                      <TD>{rosterSubject.name}</TD>
                      <TD>
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          {student.subjects[0]?.type ?? "MAJOR"}
                        </span>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Class</TH>
            <TH>Subject</TH>
            <TH>Section</TH>
            <TH>Group</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {assignments.length === 0 ? (
            <EmptyRow colSpan={5} message="No assignments yet." />
          ) : (
            assignments.map((assignment) => (
              <TR key={assignment.id}>
                <TD>{assignment.class.name}</TD>
                <TD className="font-medium">{assignment.subject.name}</TD>
                <TD>{assignment.house?.name ?? "All"}</TD>
                <TD>{assignment.group ? groupLabel(assignment.group) : "Any"}</TD>
                <TD className="text-right">
                  {canDelete ? (
                    <ConfirmForm
                      action={deleteAssignment}
                      hidden={{ id: assignment.id }}
                      confirmText="Remove this subject assignment?"
                      variant="ghost"
                    >
                      Remove
                    </ConfirmForm>
                  ) : null}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
