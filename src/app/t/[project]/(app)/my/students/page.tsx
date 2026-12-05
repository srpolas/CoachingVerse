import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalTeacher } from "@/lib/portal";

export const metadata = { title: "My students" };
export const dynamic = "force-dynamic";

export default async function PortalStudentsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["TEACHER"]);

  const teacher = await loadPortalTeacher(session);
  const classIds = [
    ...new Set((teacher?.subjectTeachers ?? []).map((row) => row.subject.classId)),
  ];

  const students = classIds.length
    ? await prisma.student.findMany({
        where: {
          projectId: project.id,
          classId: { in: classIds },
          status: "ACTIVE",
          deletedAt: null,
        },
        include: {
          house: { select: { name: true } },
          class: { select: { name: true } },
        },
        orderBy: [{ classId: "asc" }, { roll: "asc" }],
        take: 500,
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My students"
        description="Students in the classes you teach."
      />
      <Table>
        <THead>
          <TR>
            <TH>Roll</TH>
            <TH>Name</TH>
            <TH>Class</TH>
            <TH>Section</TH>
            <TH>Code</TH>
          </TR>
        </THead>
        <TBody>
          {students.length === 0 ? (
            <EmptyRow colSpan={5} message="No students found." />
          ) : (
            students.map((student) => (
              <TR key={student.id}>
                <TD>{student.roll}</TD>
                <TD className="font-medium">{student.name}</TD>
                <TD>{student.class.name}</TD>
                <TD>{student.house?.name ?? "—"}</TD>
                <TD className="font-mono text-xs">{student.code}</TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
