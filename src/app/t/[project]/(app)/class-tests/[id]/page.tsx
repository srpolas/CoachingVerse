import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
import { ClassTestMarkForm } from "@/components/exams/class-test-mark-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export default async function ClassTestDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const test = await prisma.classTestExam.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: { class: true, subject: true, house: true, mainExam: true },
  });
  if (!test) notFound();

  const [students, marks] = await Promise.all([
    prisma.student.findMany({
      where: {
        projectId: project.id,
        classId: test.classId,
        deletedAt: null,
        ...(test.houseId ? { houseId: test.houseId } : {}),
      },
      orderBy: { roll: "asc" },
    }),
    prisma.classTestMark.findMany({
      where: { projectId: project.id, classTestExamId: test.id },
    }),
  ]);
  const markMap = new Map(marks.map((mark) => [mark.studentId, mark]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={test.testName}
        description={`${test.class.name} · ${test.subject.name}${
          test.house ? ` · ${test.house.name}` : ""
        }`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="outline">Full mark {money(test.fullMark)}</Badge>
        <Badge tone="outline">Pass {money(test.passMark)}</Badge>
        <Badge tone="outline">
          {students.length} student{students.length === 1 ? "" : "s"}
        </Badge>
        {test.mainExam ? (
          <Badge tone="info">Feeds {test.mainExam.name}</Badge>
        ) : null}
      </div>
      <ClassTestMarkForm
        classTestExamId={test.id}
        fullMark={money(test.fullMark)}
        students={students.map((student) => {
          const mark = markMap.get(student.id);
          return {
            id: student.id,
            code: student.code,
            name: student.name,
            roll: student.roll,
            marks: mark ? money(mark.marks) : null,
            isAbsent: mark?.isAbsent ?? false,
          };
        })}
      />
    </div>
  );
}
