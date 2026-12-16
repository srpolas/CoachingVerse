import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { ClassScopeChoices } from "@/components/users/class-scope-choices";
import { saveUser } from "@/server/actions/users";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

const ROLES = [
  { value: "ADMIN", label: "Admin" },
  { value: "PRINCIPAL", label: "Principal" },
  { value: "TEACHER", label: "Teacher" },
  { value: "EXAM_COMMITTEE", label: "Exam committee" },
  { value: "OFFICE_CLERK", label: "Office clerk" },
  { value: "LIBRARIAN", label: "Librarian" },
  { value: "STUDENT", label: "Student" },
];

export default async function NewUserPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [teachers, students, classes] = await Promise.all([
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
    }),
    prisma.student.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
      take: 200,
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Add user" description="Create a login and assign a role." />
      <RecordForm
        action={saveUser}
        cancelHref="/users"
        submitLabel="Create user"
        fields={[
          { name: "name", label: "Full name", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          {
            name: "role",
            label: "Role",
            type: "select",
            required: true,
            options: ROLES,
          },
          { name: "password", label: "Password", type: "text", required: true },
          {
            name: "teacherId",
            label: "Link to teacher",
            type: "select",
            options: [
              { value: "", label: "Not linked" },
              ...teachers.map((teacher) => ({
                value: teacher.id,
                label: `${teacher.name} (${teacher.code})`,
              })),
            ],
          },
          {
            name: "studentId",
            label: "Link to student",
            type: "select",
            options: [
              { value: "", label: "Not linked" },
              ...students.map((student) => ({
                value: student.id,
                label: `${student.name} (${student.code})`,
              })),
            ],
          },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
        footer={<ClassScopeChoices classes={classes} />}
      />
    </div>
  );
}
