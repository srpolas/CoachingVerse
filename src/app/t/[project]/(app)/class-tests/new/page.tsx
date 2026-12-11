import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { ClassTestForm } from "@/components/exams/class-test-form";
import { saveClassTest } from "@/server/actions/class-tests";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export default async function NewClassTestPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, subjects, houses, exams, teachers] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { order: "asc" },
    }),
    prisma.exam.findMany({
      where: { projectId: project.id, deletedAt: null, category: "MAIN" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="New class test"
        description="A class test is one mark out of its full mark, taken by a class, a section or a group."
      />
      <ClassTestForm
        mode="create"
        action={saveClassTest}
        cancelHref="/class-tests"
        classes={classes.map((cls) => ({ id: cls.id, label: cls.name }))}
        sections={houses.map((house) => ({
          id: house.id,
          label: house.name,
          classId: house.classId,
        }))}
        subjects={subjects.map((subject) => ({
          id: subject.id,
          label: subject.name,
          classId: subject.classId,
        }))}
        exams={exams.map((exam) => ({
          id: exam.id,
          label: exam.name,
          classId: exam.classId,
        }))}
        teachers={teachers.map((teacher) => ({
          id: teacher.id,
          label: `${teacher.name}${teacher.designation ? ` — ${teacher.designation}` : ""}`,
        }))}
      />
    </div>
  );
}
