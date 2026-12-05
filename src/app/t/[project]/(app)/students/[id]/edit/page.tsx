import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { StudentForm } from "@/components/people/student-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveStudent } from "@/server/actions/people";

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [student, classes] = await Promise.all([
    prisma.student.findFirst({
      where: { id, projectId: project.id, deletedAt: null },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      include: {
        houses: {
          where: { deletedAt: null },
          orderBy: { order: "asc" },
          select: { id: true, name: true, code: true },
        },
      },
    }),
  ]);
  if (!student) notFound();

  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${student.name}`} />
      <StudentForm
        action={saveStudent}
        submitLabel="Save changes"
        classes={classes.map((cls) => ({
          id: cls.id,
          name: cls.name,
          houses: cls.houses,
        }))}
        initial={{
          id: student.id,
          code: student.code,
          roll: student.roll,
          classId: student.classId,
          houseId: student.houseId,
          group: student.group,
          session: student.session ?? "",
          status: student.status,
          name: student.name,
          nameBangla: student.nameBangla ?? "",
          fatherName: student.fatherName ?? "",
          motherName: student.motherName ?? "",
          guardianName: student.guardianName ?? "",
          guardianMobile: student.guardianMobile ?? "",
          studentMobile: student.studentMobile ?? "",
          dob: student.dob ? student.dob.toISOString().slice(0, 10) : "",
          gender: student.gender ?? "",
          religion: student.religion ?? "",
          bloodGroup: student.bloodGroup ?? "",
          nid: student.nid ?? "",
          birthCertNo: student.birthCertNo ?? "",
          presentAddress: student.presentAddress ?? "",
          permanentAddress: student.permanentAddress ?? "",
          photoUrl: student.photoUrl,
        }}
      />
    </div>
  );
}
