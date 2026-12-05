import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { CloneSubjectsForm } from "@/components/academic/clone-subjects-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Clone subjects" };

export default async function CloneSubjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const slug = (await params).project;
  const { source = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { subjects: { where: { deletedAt: null } } } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clone subjects"
        description="Copy a class's subjects, assessment components, teachers and two-paper links into another class. You see exactly what will happen before anything is written."
      />
      <CloneSubjectsForm
        classes={classes.map((cls) => ({
          id: cls.id,
          name: cls.name,
          subjectCount: cls._count.subjects,
        }))}
        initialSourceId={
          classes.some((cls) => cls.id === source) ? source : ""
        }
      />
    </div>
  );
}
