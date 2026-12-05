import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import { RecordForm } from "@/components/forms/record-form";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent, loadPortalTeacher } from "@/lib/portal";
import { changePassword } from "@/server/actions/auth";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My profile" };
export const dynamic = "force-dynamic";

export default async function PortalProfilePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT", "TEACHER"]);

  const details: Array<[string, string]> = [];

  if (session.role === "TEACHER") {
    const teacher = await loadPortalTeacher(session);
    if (teacher) {
      details.push(
        ["Name", teacher.name],
        ["Code", teacher.code],
        ["Designation", teacher.designation ?? "—"],
        ["Mobile", teacher.mobile ?? "—"],
        ["Email", teacher.email ?? "—"],
        ["Joined", teacher.joinDate ? formatDate(teacher.joinDate) : "—"],
      );
    }
  } else {
    const student = await loadPortalStudent(session);
    if (student) {
      details.push(
        ["Name", student.name],
        ["Student ID (username)", student.code],
        ["Class", student.class.name],
        ["Section", student.house?.name ?? "—"],
        ["Roll", String(student.roll)],
        ["Session", student.session ?? "—"],
        ["Email", student.email ?? "—"],
        ["Date of birth", student.dob ? formatDate(student.dob) : "—"],
        ["Father", student.fatherName ?? "—"],
        ["Mother", student.motherName ?? "—"],
        ["Guardian", student.guardianName ?? "—"],
        ["Guardian mobile", student.guardianMobile ?? "—"],
        ["Address", student.presentAddress ?? "—"],
        ["Previous institute", student.previousInstituteName ?? "—"],
        ["Public exam", student.publicExamName ?? "—"],
        ["Public exam GPA", student.publicExamGpa ?? "—"],
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My profile" description="Your account details." />

      <Card className="p-5">
        {details.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No profile is linked to this account. Please contact the office.
          </p>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Change password</h2>
        <RecordForm
          action={changePassword}
          submitLabel="Update password"
          fields={[
            {
              name: "current",
              label: "Current password",
              type: "password",
              required: true,
            },
            { name: "next", label: "New password", type: "password", required: true },
            {
              name: "confirm",
              label: "Confirm new password",
              type: "password",
              required: true,
            },
          ]}
        />
      </Card>
    </div>
  );
}
