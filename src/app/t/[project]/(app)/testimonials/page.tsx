import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Badge, Card } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import {
  markTestimonialIssued,
  savePublicExam,
} from "@/server/actions/testimonials";
import { markGeneralTestimonialIssued } from "@/server/actions/testimonials";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Testimonials & TC" };
export const dynamic = "force-dynamic";

type PublicExam = {
  name?: string | null;
  group?: string | null;
  roll?: string | null;
  regNo?: string | null;
  session?: string | null;
  year?: string | null;
  gpa?: string | null;
};

type PublicExamRow = {
  publicExamName: string | null;
  publicExamGroup: string | null;
  publicExamRoll: string | null;
  publicExamRegistration: string | null;
  publicExamSession: string | null;
  publicExamPassingYear: string | null;
  publicExamGpa: string | null;
};

/** Public-exam details live on the student record; read them for printing. */
function publicExamOf(student: PublicExamRow): PublicExam {
  return {
    name: student.publicExamName,
    group: student.publicExamGroup,
    roll: student.publicExamRoll,
    regNo: student.publicExamRegistration,
    session: student.publicExamSession,
    year: student.publicExamPassingYear,
    gpa: student.publicExamGpa,
  };
}

export default async function TestimonialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    print?: string;
    tc?: string;
  }>;
}) {
  const slug = (await params).project;
  const { classId = "", print = "", tc = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Testimonials", "edit");

  const include = {
    house: { select: { name: true } },
    class: { select: { name: true } },
  } as const;

  const [classes, students, printStudent, tcStudent, tcStudents] =
    await Promise.all([
      prisma.class.findMany({
        where: { projectId: project.id, deletedAt: null },
        orderBy: { numericalOrder: "asc" },
      }),
      classId
        ? prisma.student.findMany({
            where: { projectId: project.id, classId, deletedAt: null },
            include,
            orderBy: { roll: "asc" },
          })
        : Promise.resolve([]),
      print
        ? prisma.student.findFirst({
            where: { id: print, projectId: project.id, deletedAt: null },
            include,
          })
        : Promise.resolve(null),
      tc
        ? prisma.student.findFirst({
            where: { id: tc, projectId: project.id, deletedAt: null },
            include,
          })
        : Promise.resolve(null),
      prisma.student.findMany({
        where: { projectId: project.id, status: "TC", deletedAt: null },
        include,
        orderBy: { tcDate: "desc" },
        take: 100,
      }),
    ]);

  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Testimonials & TC"
          description="Print testimonials and transfer certificates, and track what has been issued."
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Class
            <Select name="classId" defaultValue={classId} className="w-52">
              <option value="">Select class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="outline">
            Load students
          </Button>
        </form>
      </div>

      {printStudent ? (
        <Card className="p-8 print:border-black">
          <div className="text-center">
            <h1 className="text-xl font-bold">{orgName}</h1>
            <p className="mt-1 text-sm uppercase tracking-widest text-muted-foreground">
              Testimonial
            </p>
            <p className="text-xs text-muted-foreground">
              Serial {printStudent.testimonialSerial ?? "—"} ·{" "}
              {printStudent.testimonialDate
                ? formatDate(printStudent.testimonialDate)
                : "draft"}
            </p>
          </div>
          <div className="mt-6 space-y-2 text-sm">
            <p>
              This is to certify that{" "}
              <span className="font-semibold">{printStudent.name}</span>
              {printStudent.fatherName ? (
                <>
                  , son/daughter of{" "}
                  <span className="font-semibold">{printStudent.fatherName}</span>
                </>
              ) : null}
              , was a student of this institution in class{" "}
              {printStudent.class.name}
              {printStudent.house ? `, section ${printStudent.house.name}` : ""}.
            </p>
            <p>
              Roll {printStudent.roll}
              {printStudent.session ? ` · Session ${printStudent.session}` : ""}.
            </p>
            {(() => {
              const exam = publicExamOf(printStudent);
              if (!exam?.name) return null;
              return (
                <p>
                  {exam.name}
                  {exam.group ? ` (${exam.group})` : ""} — Roll {exam.roll ?? "—"}
                  {exam.regNo ? `, Reg ${exam.regNo}` : ""}
                  {exam.year ? `, ${exam.year}` : ""}
                  {exam.gpa ? `, GPA ${exam.gpa}` : ""}.
                </p>
              );
            })()}
            <p>
              We wish every success in future endeavours.
            </p>
          </div>
          <div className="mt-10 flex justify-between text-xs text-muted-foreground">
            <span>Date: {formatDate(new Date())}</span>
            <span>Principal's signature</span>
          </div>
          <div className="no-print mt-6">
            <PrintButton label="Print testimonial" />
          </div>
        </Card>
      ) : null}

      {tcStudent ? (
        <Card className="p-8 print:border-black">
          <div className="text-center">
            <h1 className="text-xl font-bold">{orgName}</h1>
            <p className="mt-1 text-sm uppercase tracking-widest text-muted-foreground">
              Transfer certificate
            </p>
          </div>
          <div className="mt-6 space-y-2 text-sm">
            <p>
              This is to certify that{" "}
              <span className="font-semibold">{tcStudent.name}</span>
              {tcStudent.fatherName ? (
                <>
                  , son/daughter of {tcStudent.fatherName}
                </>
              ) : null}
              , was a student of class {tcStudent.class.name} — roll{" "}
              {tcStudent.roll}.
            </p>
            <p>
              The student has been issued a transfer certificate on{" "}
              {tcStudent.tcDate ? formatDate(tcStudent.tcDate) : "—"}
              {tcStudent.tcReason ? ` (${tcStudent.tcReason})` : ""}.
            </p>
          </div>
          <div className="mt-10 flex justify-between text-xs text-muted-foreground">
            <span>Date: {formatDate(new Date())}</span>
            <span>Principal's signature</span>
          </div>
          <div className="no-print mt-6">
            <PrintButton label="Print TC" />
          </div>
        </Card>
      ) : null}

      {classId ? (
        <Table>
          <THead>
            <TR>
              <TH>Roll</TH>
              <TH>Name</TH>
              <TH>Section</TH>
              <TH>Public exam</TH>
              <TH>Exam testimonial</TH>
              <TH>Character certificate</TH>
              {canEdit ? <TH /> : null}
            </TR>
          </THead>
          <TBody>
            {students.length === 0 ? (
              <EmptyRow colSpan={canEdit ? 7 : 6} message="No students." />
            ) : (
              students.map((student) => {
                const exam = publicExamOf(student);
                return (
                  <TR key={student.id}>
                    <TD>{student.roll}</TD>
                    <TD className="font-medium">{student.name}</TD>
                    <TD>{student.house.name}</TD>
                    <TD className="text-xs">
                      {exam?.name
                        ? `${exam.name}${exam.gpa ? ` · GPA ${exam.gpa}` : ""}`
                        : "—"}
                    </TD>
                    <TD>
                      <Badge
                        tone={student.testimonialIssued ? "success" : "neutral"}
                      >
                        {student.testimonialIssued ? "Issued" : "Not issued"}
                      </Badge>
                    </TD>
                    <TD>
                      <Badge
                        tone={student.generalTestimonialIssued ? "success" : "neutral"}
                      >
                        {student.generalTestimonialIssued ? "Issued" : "Not issued"}
                      </Badge>
                    </TD>
                    {canEdit ? (
                      <TD>
                        <div className="flex flex-wrap items-center gap-3">
                          <Link
                            href={`/testimonials?classId=${classId}&print=${student.id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            Print
                          </Link>
                          {student.testimonialIssued ? (
                            <ConfirmForm
                              action={markTestimonialIssued}
                              hidden={{ studentId: student.id, issued: "false" }}
                              confirmText={`Clear the issued mark for ${student.name}?`}
                              variant="ghost"
                            >
                              Revoke
                            </ConfirmForm>
                          ) : (
                            <ConfirmForm
                              action={markTestimonialIssued}
                              hidden={{ studentId: student.id, issued: "true" }}
                              confirmText={`Mark a testimonial as issued for ${student.name}?`}
                              variant="outline"
                            >
                              Mark issued
                            </ConfirmForm>
                          )}
                          <Link
                            href={`/testimonials/${student.id}/print?type=exam`}
                            target="_blank"
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            Print
                          </Link>
                          <details className="text-xs">
                            <summary className="cursor-pointer text-muted-foreground">
                              Character certificate
                            </summary>
                            <div className="mt-2 space-y-2">
                              <RecordForm
                                action={markGeneralTestimonialIssued}
                                submitLabel={student.generalTestimonialIssued ? "Mark as not issued" : "Mark as issued"}
                                hidden={{
                                  studentId: student.id,
                                  issued: student.generalTestimonialIssued ? "false" : "true",
                                }}
                                fields={[
                                  {
                                    name: "memo",
                                    label: "Memo number",
                                    placeholder: "Made up when left blank",
                                    defaultValue: student.generalTestimonialMemo ?? "",
                                  },
                                ]}
                              />
                              {student.generalTestimonialIssued ? (
                                <Link
                                  href={`/testimonials/${student.id}/print?type=general`}
                                  target="_blank"
                                  className="text-sm font-medium text-primary hover:underline"
                                >
                                  Print character certificate
                                </Link>
                              ) : null}
                            </div>
                          </details>
                          <details className="text-xs">
                            <summary className="cursor-pointer text-muted-foreground">
                              Public exam
                            </summary>
                            <div className="mt-2">
                              <RecordForm
                                action={savePublicExam}
                                submitLabel="Save"
                                hidden={{ studentId: student.id }}
                                fields={[
                                  {
                                    name: "publicExamName",
                                    label: "Exam",
                                    defaultValue: exam?.name ?? "",
                                  },
                                  {
                                    name: "publicExamGroup",
                                    label: "Group",
                                    defaultValue: exam?.group ?? "",
                                  },
                                  {
                                    name: "publicExamRoll",
                                    label: "Roll",
                                    defaultValue: exam?.roll ?? "",
                                  },
                                  {
                                    name: "publicExamRegistration",
                                    label: "Reg. no",
                                    defaultValue: exam?.regNo ?? "",
                                  },
                                  {
                                    name: "publicExamSession",
                                    label: "Session",
                                    defaultValue: exam?.session ?? "",
                                  },
                                  {
                                    name: "publicExamPassingYear",
                                    label: "Year",
                                    defaultValue: exam?.year ?? "",
                                  },
                                  {
                                    name: "publicExamGpa",
                                    label: "GPA",
                                    defaultValue: exam?.gpa ?? "",
                                  },
                                ]}
                              />
                            </div>
                          </details>
                        </div>
                      </TD>
                    ) : null}
                  </TR>
                );
              })
            )}
          </TBody>
        </Table>
      ) : null}

      {tcStudents.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Students with TC issued</h2>
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Class</TH>
                <TH>Roll</TH>
                <TH>TC date</TH>
                <TH>Reason</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {tcStudents.map((student) => (
                <TR key={student.id}>
                  <TD className="font-medium">{student.name}</TD>
                  <TD>{student.class.name}</TD>
                  <TD>{student.roll}</TD>
                  <TD>{student.tcDate ? formatDate(student.tcDate) : "—"}</TD>
                  <TD className="text-xs">{student.tcReason ?? "—"}</TD>
                  <TD className="text-right">
                    <Link
                      href={`/testimonials?tc=${student.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Print TC
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}
