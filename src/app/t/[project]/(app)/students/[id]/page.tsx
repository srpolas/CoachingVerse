import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StudentSubjectsForm } from "@/components/people/student-subjects-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  deleteStudent,
  setStudentStatus,
} from "@/server/actions/people";
import { formatCurrency, formatDate, money } from "@/lib/utils";

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const student = await prisma.student.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: true,
      house: true,
      subjects: { include: { subject: true } },
      feeAccount: { include: { package: true } },
      user: { select: { email: true, status: true, role: true } },
    },
  });
  if (!student) notFound();

  const classSubjects = await prisma.subject.findMany({
    where: {
      projectId: project.id,
      classId: student.classId,
      deletedAt: null,
    },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={student.name}
        description={`${student.code} · ${student.class.name} · ${student.house.name}`}
        actions={
          <Link href={`/students/${student.id}/edit`}>
            <Button>
              <Pencil className="h-4 w-4" /> Edit profile
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge
          tone={
            student.status === "ACTIVE"
              ? "success"
              : student.status === "INACTIVE"
                ? "warning"
                : "neutral"
          }
        >
          {student.status}
        </Badge>
        <Badge tone="outline">Roll {student.roll}</Badge>
        <Badge tone="outline">{student.group.replace("_", " ")}</Badge>
        {student.session ? <Badge tone="outline">Session {student.session}</Badge> : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-[140px_1fr]">
              <div>
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-2xl bg-muted text-3xl font-semibold">
                  {student.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={student.photoUrl} alt="" className="h-32 w-32 object-cover" />
                  ) : (
                    student.name.slice(0, 1)
                  )}
                </div>
              </div>
              <div className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Row label="Father" value={student.fatherName} />
                <Row label="Mother" value={student.motherName} />
                <Row label="Guardian" value={student.guardianName} />
                <Row label="Guardian mobile" value={student.guardianMobile} />
                <Row label="Student mobile" value={student.studentMobile} />
                <Row label="Date of birth" value={student.dob ? formatDate(student.dob) : null} />
                <Row label="Gender" value={student.gender} />
                <Row label="Religion" value={student.religion} />
                <Row label="Blood group" value={student.bloodGroup?.replace("_POSITIVE", "+").replace("_NEGATIVE", "-")} />
                <Row label="NID" value={student.nid} />
                <Row label="Birth certificate" value={student.birthCertNo} />
                <Row label="Present address" value={student.presentAddress} />
                <Row label="Permanent address" value={student.permanentAddress} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Full profile</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-2">
              <Section title="Personal & academic">
                <Row label="Name (Bangla)" value={student.nameBangla} />
                <Row label="Nickname" value={student.nickName} />
                <Row label="Email" value={student.email} />
                <Row label="Previous institute" value={student.previousInstituteName} />
                <Row label="Class registration" value={student.classRegistrationNumber} />
                <Row label="Board registration" value={student.boardRegistration} />
                <Row label="Board roll" value={student.boardRoll} />
                <Row
                  label="Family yearly income"
                  value={
                    student.familyYearlyIncome == null
                      ? null
                      : String(money(student.familyYearlyIncome))
                  }
                />
              </Section>
              <Section title="Parents">
                <Row label="Father (Bangla)" value={student.fatherNameBangla} />
                <Row label="Father NID" value={student.fatherNid} />
                <Row label="Father occupation" value={student.fatherOccupation} />
                <Row label="Father mobile" value={student.fatherMobile} />
                <Row label="Mother (Bangla)" value={student.motherNameBangla} />
                <Row label="Mother NID" value={student.motherNid} />
                <Row label="Mother occupation" value={student.motherOccupation} />
                <Row label="Mother mobile" value={student.motherMobile} />
              </Section>
              <Section title="Public exam">
                <Row label="Exam" value={student.publicExamName} />
                <Row label="Group" value={student.publicExamGroup} />
                <Row label="Roll" value={student.publicExamRoll} />
                <Row label="Registration" value={student.publicExamRegistration} />
                <Row label="Session" value={student.publicExamSession} />
                <Row label="Passing year" value={student.publicExamPassingYear} />
                <Row label="GPA" value={student.publicExamGpa} />
                <Row label="Grade" value={student.publicExamGrade} />
              </Section>
              <Section title="Addresses">
                <Row label="Present village" value={student.presentVillage} />
                <Row label="Present post office" value={student.presentPostOffice} />
                <Row label="Present thana" value={student.presentThana} />
                <Row label="Present district" value={student.presentDistrict} />
                <Row label="Present holding" value={student.presentHoldingNumber} />
                <Row label="Permanent village" value={student.permanentVillage} />
                <Row label="Permanent post office" value={student.permanentPostOffice} />
                <Row label="Permanent thana" value={student.permanentThana} />
                <Row label="Permanent district" value={student.permanentDistrict} />
                <Row label="Permanent holding" value={student.permanentHoldingNumber} />
              </Section>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Subjects</CardTitle>
              <p className="text-sm text-muted-foreground">
                The fourth subject improves GPA above 2.00 and is excluded from
                the divisor.
              </p>
            </CardHeader>
            <CardContent>
              <StudentSubjectsForm
                studentId={student.id}
                subjects={classSubjects.map((subject) => ({
                  id: subject.id,
                  name: subject.name,
                  code: subject.code,
                }))}
                initial={student.subjects.map((row) => ({
                  id: row.subjectId,
                  name: row.subject.name,
                  type: row.type,
                }))}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Portal account</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Username" value={student.user?.email ?? "Not created"} />
              <Row label="Role" value={student.user?.role ?? "—"} />
              <Row
                label="Status"
                value={student.user ? (student.user.status ? "Active" : "Disabled") : "—"}
              />
              <p className="text-xs text-muted-foreground">
                The initial password is the guardian mobile number. The student
                changes it after signing in.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Fee account</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row
                label="Package"
                value={student.feeAccount?.package?.name ?? "Not assigned"}
              />
              <Row
                label="Balance"
                value={formatCurrency(money(student.feeAccount?.balance ?? 0))}
              />
              <Row label="Status" value={student.feeAccount?.status ?? "—"} />
              <Row
                label="Payment lock"
                value={student.feeAccount?.isLocked ? "Locked" : "Unlocked"}
              />
              <Link
                href="/fees/accounts"
                className="inline-block text-sm font-medium text-primary hover:underline"
              >
                Manage fee accounts
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <ConfirmForm
                action={setStudentStatus}
                hidden={{ id: student.id, status: "ACTIVE" }}
                confirmText={`Set ${student.name} active?`}
                variant="default"
                className="w-full"
              >
                Mark active
              </ConfirmForm>
              <ConfirmForm
                action={setStudentStatus}
                hidden={{ id: student.id, status: "INACTIVE" }}
                confirmText={`Set ${student.name} inactive?`}
                variant="outline"
                className="w-full"
              >
                Mark inactive
              </ConfirmForm>
              <ConfirmForm
                action={setStudentStatus}
                hidden={{ id: student.id, status: "TC" }}
                confirmText={`Issue a transfer certificate for ${student.name}?`}
                variant="outline"
                className="w-full"
              >
                Issue TC
              </ConfirmForm>
              <ConfirmForm
                action={deleteStudent}
                hidden={{ id: student.id }}
                confirmText={`Delete ${student.name}?`}
                variant="destructive"
                className="w-full"
              >
                Delete student
              </ConfirmForm>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border py-1.5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}
