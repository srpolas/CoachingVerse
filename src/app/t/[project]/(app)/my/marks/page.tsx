import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalTeacher } from "@/lib/portal";

export const metadata = { title: "My mark entry" };
export const dynamic = "force-dynamic";

export default async function PortalMarksPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["TEACHER"]);

  const teacher = await loadPortalTeacher(session);
  const subjectIds = (teacher?.subjectTeachers ?? []).map((row) => row.subjectId);
  const classIds = [
    ...new Set((teacher?.subjectTeachers ?? []).map((row) => row.subject.classId)),
  ];

  const exams = classIds.length
    ? await prisma.exam.findMany({
        where: {
          projectId: project.id,
          deletedAt: null,
          classId: { in: classIds },
        },
        include: {
          class: { select: { name: true } },
          subjects: { include: { subject: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My mark entry"
        description="Enter marks for the subjects you teach."
      />

      {subjectIds.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No subjects are assigned to you yet.
        </Card>
      ) : (
        exams.map((exam) => {
          const mine = exam.subjects.filter((row) =>
            subjectIds.includes(row.subjectId),
          );
          if (mine.length === 0) return null;
          return (
            <Card key={exam.id} className="p-5">
              <h2 className="mb-3 text-sm font-semibold">
                {exam.name}{" "}
                <span className="font-normal text-muted-foreground">
                  · {exam.class.name}
                </span>
              </h2>
              <ul className="space-y-2 text-sm">
                {mine.map((examSubject) => (
                  <li
                    key={examSubject.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span>{examSubject.subject.name}</span>
                    <Link
                      href={`/marks?examId=${exam.id}&subjectId=${examSubject.subjectId}`}
                      className="text-primary hover:underline"
                    >
                      Enter marks
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })
      )}
    </div>
  );
}
