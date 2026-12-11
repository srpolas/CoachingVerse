import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { StudentForm } from "@/components/people/student-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveStudent } from "@/server/actions/people";
import { toDateInputValue } from "@/lib/utils";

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
          roll: String(student.roll),
          classId: student.classId,
          houseId: student.houseId,
          group: student.group,
          session: student.session ?? "",
          status: student.status,
          name: student.name,
          nameBangla: student.nameBangla ?? "",
          nickName: student.nickName ?? "",
          email: student.email ?? "",
          previousInstituteName: student.previousInstituteName ?? "",
          classRegistrationNumber: student.classRegistrationNumber ?? "",
          boardRegistration: student.boardRegistration ?? "",
          boardRoll: student.boardRoll ?? "",
          fatherName: student.fatherName ?? "",
          fatherNameBangla: student.fatherNameBangla ?? "",
          fatherNid: student.fatherNid ?? "",
          fatherOccupation: student.fatherOccupation ?? "",
          fatherMobile: student.fatherMobile ?? "",
          motherName: student.motherName ?? "",
          motherNameBangla: student.motherNameBangla ?? "",
          motherNid: student.motherNid ?? "",
          motherOccupation: student.motherOccupation ?? "",
          motherMobile: student.motherMobile ?? "",
          guardianName: student.guardianName ?? "",
          guardianMobile: student.guardianMobile ?? "",
          studentMobile: student.studentMobile ?? "",
          familyYearlyIncome:
            student.familyYearlyIncome == null
              ? ""
              : String(Number(student.familyYearlyIncome)),
          dob: student.dob ? toDateInputValue(student.dob) : "",
          gender: student.gender ?? "",
          religion: student.religion ?? "",
          bloodGroup: student.bloodGroup ?? "",
          nid: student.nid ?? "",
          birthCertNo: student.birthCertNo ?? "",
          publicExamName: student.publicExamName ?? "",
          publicExamGroup: student.publicExamGroup ?? "",
          publicExamRoll: student.publicExamRoll ?? "",
          publicExamRegistration: student.publicExamRegistration ?? "",
          publicExamSession: student.publicExamSession ?? "",
          publicExamPassingYear: student.publicExamPassingYear ?? "",
          publicExamGpa: student.publicExamGpa ?? "",
          publicExamGrade: student.publicExamGrade ?? "",
          presentVillage: student.presentVillage ?? "",
          presentPostOffice: student.presentPostOffice ?? "",
          presentThana: student.presentThana ?? "",
          presentDistrict: student.presentDistrict ?? "",
          presentHoldingNumber: student.presentHoldingNumber ?? "",
          permanentVillage: student.permanentVillage ?? "",
          permanentPostOffice: student.permanentPostOffice ?? "",
          permanentThana: student.permanentThana ?? "",
          permanentDistrict: student.permanentDistrict ?? "",
          permanentHoldingNumber: student.permanentHoldingNumber ?? "",
          photoUrl: student.photoUrl,
        }}
      />
    </div>
  );
}
