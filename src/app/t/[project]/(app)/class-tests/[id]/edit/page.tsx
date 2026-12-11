import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { ClassTestForm } from "@/components/exams/class-test-form";
import { saveClassTest } from "@/server/actions/class-tests";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { toDateInputValue } from "@/lib/utils";

export default async function EditClassTestPage({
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
    include: { class: { select: { name: true } }, subject: { select: { name: true } } },
  });
  if (!test) notFound();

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
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${test.testName}`}
        description={`${test.class.name} · ${test.subject.name}`}
      />
      <ClassTestForm
        mode="edit"
        action={saveClassTest}
        cancelHref={`/class-tests/${test.id}`}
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
        initial={{
          id: test.id,
          testName: test.testName,
          classId: test.classId,
          houseId: test.houseId ?? "",
          group: test.group ?? "COMMON",
          subjectId: test.subjectId,
          mainExamId: test.mainExamId ?? "",
          testDate: toDateInputValue(test.testDate),
          fullMark: String(Number(test.fullMark)),
          passMark: String(Number(test.passMark)),
          roomNo: test.roomNo ?? "",
          startTime: test.startTime ?? "",
          endTime: test.endTime ?? "",
          teacherIds: Array.isArray(test.teacherIds)
            ? (test.teacherIds as string[])
            : [],
        }}
      />
    </div>
  );
}
