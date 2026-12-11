import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { ClassTestBatchForm } from "@/components/exams/class-test-batch-form";
import { prisma } from "@/lib/db";
import { classTestOptions } from "@/lib/class-test-options";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Create class tests" };

export default async function ClassTestBatchPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const [options, subjects, teachers] = await Promise.all([
    classTestOptions(project.id),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      select: {
        id: true,
        name: true,
        classId: true,
        subjectTeachers: {
          where: { teacher: { deletedAt: null } },
          select: { teacher: { select: { name: true } } },
        },
      },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create class tests"
        description="One test for each subject of a class, named “Subject CT-1”, all on the same routine."
      />
      <ClassTestBatchForm
        classes={options.classes}
        exams={options.exams}
        sections={options.sections}
        subjects={subjects.map((subject) => ({
          id: subject.id,
          label: subject.name,
          classId: subject.classId,
          teachers: subject.subjectTeachers
            .map((row) => row.teacher.name)
            .filter(Boolean)
            .join(", "),
        }))}
        teachers={teachers.map((teacher) => ({ id: teacher.id, label: teacher.name }))}
        teacherLocked={session.role === "TEACHER"}
      />
      <p className="text-xs text-muted-foreground">
        A subject that already has a test by that name in the same section and
        group is skipped. The routine of the new tests is kept on the{" "}
        <a href="/class-tests/routines" className="text-primary hover:underline">
          class-test routine
        </a>{" "}
        page.
      </p>
    </div>
  );
}
