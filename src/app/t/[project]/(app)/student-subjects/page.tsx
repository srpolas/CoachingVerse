import { notFound } from "next/navigation";
import type { GroupType } from "@prisma/client";
import { PageHeader } from "@/components/ui/layout";
import {
  StudentSubjectBoard,
  type BoardStudent,
  type BoardSubject,
} from "@/components/academic/student-subject-board";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Student subjects" };

const GROUPS: GroupType[] = ["COMMON", "SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"];

export default async function StudentSubjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    houseId?: string;
    group?: string;
  }>;
}) {
  const slug = (await params).project;
  const { classId = "", houseId = "", group = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Subjects", "edit");

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  const validGroup = GROUPS.find((value) => value === group);
  let houses: Array<{ id: string; name: string }> = [];
  let students: BoardStudent[] = [];
  let subjects: BoardSubject[] = [];
  // A section left over from a previous class selection must not filter anything.
  let effectiveHouse = "";

  if (classId) {
    houses = await prisma.house.findMany({
      where: { projectId: project.id, classId, deletedAt: null },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    });
    effectiveHouse = houses.some((house) => house.id === houseId) ? houseId : "";

    const rows = await prisma.student.findMany({
      where: {
        projectId: project.id,
        classId,
        deletedAt: null,
        status: "ACTIVE",
        ...(effectiveHouse ? { houseId: effectiveHouse } : {}),
        ...(validGroup ? { group: validGroup } : {}),
      },
      include: {
        subjects: { include: { subject: { select: { name: true } } } },
      },
      orderBy: { roll: "asc" },
    });
    students = rows.map((student) => ({
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      subjects: student.subjects.map((row) => ({
        subjectId: row.subjectId,
        subjectName: row.subject.name,
        type: row.type,
      })),
    }));
    subjects = await prisma.subject.findMany({
      where: { projectId: project.id, classId, deletedAt: null, status: true },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, code: true },
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student subjects"
        description="Assign subjects to many students at once. Only a student's assigned subjects count towards their result; a student with none is treated as taking every subject of the exam."
      />
      <StudentSubjectBoard
        students={students}
        subjects={subjects}
        filters={{ classId, houseId: effectiveHouse, group: validGroup ?? "" }}
        classes={classes}
        houses={houses}
        canEdit={canEdit}
      />
    </div>
  );
}
