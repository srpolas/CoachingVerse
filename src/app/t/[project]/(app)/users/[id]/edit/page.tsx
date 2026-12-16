import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { ClassScopeChoices } from "@/components/users/class-scope-choices";
import { parseClassScope } from "@/lib/class-scope";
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

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [user, teachers, students, classes] = await Promise.all([
    prisma.user.findFirst({ where: { id, projectId: project.id } }),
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
  if (!user) notFound();
  const scopedClassIds = parseClassScope(user.allowedClassIds) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${user.name}`} />
      <RecordForm
        action={saveUser}
        cancelHref="/users"
        submitLabel="Save user"
        hidden={{ id: user.id }}
        fields={[
          { name: "name", label: "Full name", required: true, defaultValue: user.name },
          { name: "email", label: "Email", type: "email", required: true, defaultValue: user.email },
          {
            name: "role",
            label: "Role",
            type: "select",
            required: true,
            defaultValue: user.role,
            options: ROLES,
          },
          {
            name: "password",
            label: "New password",
            type: "text",
            hint: "Leave blank to keep the current password.",
          },
          {
            name: "teacherId",
            label: "Link to teacher",
            type: "select",
            defaultValue: user.teacherId ?? "",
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
            defaultValue: user.studentId ?? "",
            options: [
              { value: "", label: "Not linked" },
              ...students.map((student) => ({
                value: student.id,
                label: `${student.name} (${student.code})`,
              })),
            ],
          },
          { name: "status", label: "Active", type: "checkbox", defaultValue: user.status },
        ]}
        footer={<ClassScopeChoices classes={classes} selected={scopedClassIds} />}
      />
    </div>
  );
}
