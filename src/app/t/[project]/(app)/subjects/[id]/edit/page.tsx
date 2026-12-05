import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { SubjectForm } from "@/components/academic/subject-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { recordedMarksByComponent } from "@/lib/academic-marks";
import { subjectGroups } from "@/lib/academic";
import { money } from "@/lib/utils";

export const metadata = { title: "Edit subject" };

export default async function EditSubjectPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [subject, classes, subjects, teachers, recorded] = await Promise.all([
    prisma.subject.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
      include: {
        markingOptions: { orderBy: { order: "asc" } },
        subjectTeachers: true,
      },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { subjects: { where: { deletedAt: null } } } },
      },
    }),
    prisma.subject.findMany({
      where: { projectId: project.id, deletedAt: null },
      select: { id: true, name: true, code: true, classId: true },
      orderBy: { name: "asc" },
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null, status: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    recordedMarksByComponent(project.id, id),
  ]);
  if (!subject) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${subject.name}`}
        description="Change the details, assessment components or teachers, then save."
      />
      <SubjectForm
        initial={{
          id: subject.id,
          classId: subject.classId,
          name: subject.name,
          code: subject.code,
          groups: subjectGroups(subject)
            .filter((group) => group !== "COMMON")
            .map(String),
          bindSubjectId: subject.bindSubjectId,
          improveAmount: money(subject.improveAmount),
          numericalOrder: subject.numericalOrder,
          status: subject.status,
          teacherIds: subject.subjectTeachers.map((row) => row.teacherId),
          components: subject.markingOptions.map((option) => ({
            key: option.componentKey,
            label: option.label,
            total: money(option.totalMark),
            pass: money(option.passMark),
            convertTo:
              option.convertTo === null ? null : money(option.convertTo),
            convertPass:
              option.convertPass === null ? null : money(option.convertPass),
            includeClassTest: option.includeClassTest,
            active: option.status,
          })),
        }}
        classes={classes.map((cls) => ({
          id: cls.id,
          name: cls.name,
          subjectCount: cls._count.subjects,
        }))}
        subjects={subjects}
        teachers={teachers}
        recorded={recorded}
        cancelHref={`/subjects/${subject.id}`}
      />
    </div>
  );
}
