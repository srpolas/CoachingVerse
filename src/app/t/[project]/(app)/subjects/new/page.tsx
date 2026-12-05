import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { SubjectForm } from "@/components/academic/subject-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { defaultComponentRows } from "@/lib/academic";

export const metadata = { title: "Add subject" };

export default async function NewSubjectPage({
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
  await requireTenantSession(project);

  const [classes, subjects, teachers] = await Promise.all([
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
  ]);

  const initialClass = classes.find((cls) => cls.id === classId) ?? classes[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add subject"
        description="One save sets the basic details, the assessment components and the teachers in charge."
      />
      <SubjectForm
        initial={{
          id: null,
          classId: initialClass?.id ?? "",
          name: "",
          code: null,
          groups: [],
          bindSubjectId: null,
          improveAmount: 0,
          numericalOrder: (initialClass?._count.subjects ?? 0) + 1,
          status: true,
          teacherIds: [],
          components: defaultComponentRows(),
        }}
        classes={classes.map((cls) => ({
          id: cls.id,
          name: cls.name,
          subjectCount: cls._count.subjects,
        }))}
        subjects={subjects}
        teachers={teachers}
        cancelHref={classId ? `/subjects?classId=${classId}` : "/subjects"}
      />
    </div>
  );
}
