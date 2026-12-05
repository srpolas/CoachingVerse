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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  deleteAssignment,
  saveAssignment,
} from "@/server/actions/academic";

export const metadata = { title: "Subject assignments" };

export default async function SubjectAssignmentsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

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
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subject assignments"
        description="Decide which subjects are offered per class, section and group."
      />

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
                options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
              },
              {
                name: "subjectId",
                label: "Subject",
                type: "select",
                required: true,
                options: subjects.map((subject) => ({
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
                  ...houses.map((house) => ({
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
                <TD>{assignment.group?.replace("_", " ") ?? "Any"}</TD>
                <TD className="text-right">
                  <ConfirmForm
                    action={deleteAssignment}
                    hidden={{ id: assignment.id }}
                    confirmText="Remove this subject assignment?"
                    variant="ghost"
                  >
                    Remove
                  </ConfirmForm>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
