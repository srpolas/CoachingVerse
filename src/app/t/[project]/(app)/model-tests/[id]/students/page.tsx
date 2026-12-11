import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { ModelTestStudentPicker } from "@/components/exams/model-test-student-picker";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Model test students" };

export default async function ModelTestStudentsPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null, category: "MODEL_TEST" },
    select: {
      id: true,
      name: true,
      classId: true,
      students: { select: { studentId: true } },
    },
  });
  if (!exam) notFound();

  const students = await prisma.student.findMany({
    where: {
      projectId: project.id,
      classId: exam.classId,
      status: "ACTIVE",
      deletedAt: null,
    },
    select: {
      id: true,
      code: true,
      name: true,
      roll: true,
      house: { select: { name: true } },
    },
    orderBy: { roll: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Students of ${exam.name}`}
        description="Tick the students who sit this model test. With nobody ticked, the test falls back to the whole class roster."
        actions={
          <Link href={`/model-tests/${exam.id}`}>
            <Button variant="outline">Back to the test</Button>
          </Link>
        }
      />
      <ModelTestStudentPicker
        examId={exam.id}
        enrolled={exam.students.map((row) => row.studentId)}
        students={students.map((student) => ({
          id: student.id,
          code: student.code,
          name: student.name,
          roll: student.roll,
          houseName: student.house.name,
        }))}
      />
    </div>
  );
}
