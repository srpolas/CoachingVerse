import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { StudentSubjectManager } from "@/components/academic/student-subject-manager";

export const metadata = { title: "Student subjects" };

export default async function StudentSubjectDetailPage({
  params,
}: {
  params: Promise<{ project: string; studentId: string }>;
}) {
  const { project: slug, studentId } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Subjects", "edit");

  const student = await prisma.student.findFirst({
    where: { id: studentId, projectId: project.id, deletedAt: null },
    include: {
      class: { select: { name: true } },
      house: { select: { name: true } },
      subjects: { include: { subject: { select: { name: true, code: true } } } },
    },
  });
  if (!student) notFound();

  // Subjects offered to this student follow the class/group subject
  // assignment; without any, every active subject of the class is offered.
  const assignments = await prisma.subjectAssignment.findMany({
    where: {
      projectId: project.id,
      classId: student.classId,
      OR: [{ group: null }, { group: "COMMON" }, { group: student.group }],
    },
    include: { subject: true },
  });
  const offered = new Map<string, { id: string; name: string; code: string | null; order: number }>();
  for (const assignment of assignments) {
    const subject = assignment.subject;
    if (subject.deletedAt || !subject.status || subject.classId !== student.classId) {
      continue;
    }
    offered.set(subject.id, {
      id: subject.id,
      name: subject.name,
      code: subject.code,
      order: subject.numericalOrder,
    });
  }

  const fallbackNote = offered.size === 0;
  if (fallbackNote) {
    const every = await prisma.subject.findMany({
      where: {
        projectId: project.id,
        classId: student.classId,
        deletedAt: null,
        status: true,
      },
      select: { id: true, name: true, code: true, numericalOrder: true },
    });
    for (const subject of every) {
      offered.set(subject.id, {
        id: subject.id,
        name: subject.name,
        code: subject.code,
        order: subject.numericalOrder,
      });
    }
  }

  const enrolled = student.subjects.map((row) => ({
    id: row.id,
    subjectId: row.subjectId,
    name: row.subject.name,
    code: row.subject.code,
    type: row.type,
  }));

  // A subject the student already holds must stay addressable, whatever the assignment says.
  for (const row of student.subjects) {
    if (!offered.has(row.subjectId)) {
      offered.set(row.subjectId, {
        id: row.subjectId,
        name: row.subject.name,
        code: row.subject.code,
        order: Number.MAX_SAFE_INTEGER,
      });
    }
  }

  const available = [...offered.values()]
    .sort(
      (a, b) =>
        a.order - b.order || a.name.localeCompare(b.name),
    )
    .map(({ id, name, code }) => ({ id, name, code }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Subjects of ${student.name}`}
        description={`${student.code} · ${student.class.name}`}
      />
      <StudentSubjectManager
        student={{
          id: student.id,
          code: student.code,
          name: student.name,
          roll: student.roll,
          className: student.class.name,
          houseName: student.house?.name ?? null,
          group: student.group,
        }}
        available={available}
        enrolled={enrolled}
        canEdit={canEdit}
        fallbackNote={fallbackNote}
      />
    </div>
  );
}
