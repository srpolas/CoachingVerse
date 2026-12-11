import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ClipboardList,
  FileText,
  IdCard,
  Lock,
  Pencil,
  Unlock,
} from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { CarryClassTestButton } from "@/components/exams/carry-class-test-button";
import { ExamSubjectEditor } from "@/components/exams/exam-subject-editor";
import { AddExamSubjectForm } from "@/components/exams/add-exam-subject-form";
import { RegradeButton } from "@/components/exams/regrade-button";
import { ExamSubjectTools } from "@/components/exams/exam-subject-tools";
import { prisma } from "@/lib/db";
import { loadCarryPercent } from "@/lib/tenant-settings";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { entryClosedReason } from "@/lib/exam-entry";
import { resultTerms } from "@/lib/results";
import {
  deleteExamSubject,
  toggleExamFlag,
} from "@/server/actions/exams";
import { deleteAllSubjectMarks } from "@/server/actions/exam-tools";
import { formatDate, money } from "@/lib/utils";

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: true,
      subjects: {
        include: {
          subject: {
            include: {
              markingOptions: {
                where: { status: true },
                orderBy: { order: "asc" },
              },
            },
          },
          components: { orderBy: { order: "asc" } },
        },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      },
      _count: { select: { marks: true, admitCards: true, routines: true } },
    },
  });
  if (!exam) notFound();

  const usedSubjects = new Set(exam.subjects.map((subject) => subject.subjectId));
  const [availableSubjects, students, enrollments, markCounts, linkedTests, carryPercent, sources] =
    await Promise.all([
      prisma.subject.findMany({
        where: {
          projectId: project.id,
          classId: exam.classId,
          deletedAt: null,
          id: { notIn: [...usedSubjects] },
        },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        include: { markingOptions: { where: { status: true } } },
      }),
      prisma.student.findMany({
        where: { projectId: project.id, classId: exam.classId, deletedAt: null },
        select: { id: true },
      }),
      prisma.studentSubject.findMany({
        where: {
          projectId: project.id,
          student: { classId: exam.classId, deletedAt: null },
        },
        select: { studentId: true, subjectId: true },
      }),
      prisma.examMark.groupBy({
        by: ["subjectId"],
        where: { projectId: project.id, examId: exam.id },
        _count: { _all: true },
      }),
      prisma.classTestExam.groupBy({
        by: ["subjectId"],
        where: { projectId: project.id, mainExamId: exam.id, deletedAt: null },
        _count: { _all: true },
      }),
      loadCarryPercent(project.id),
      prisma.exam.findMany({
        where: {
          projectId: project.id,
          classId: exam.classId,
          deletedAt: null,
          id: { not: exam.id },
          isCombined: false,
          subjects: { some: {} },
        },
        select: { id: true, name: true, category: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);
  const canEdit = await canUser(session, "Exams", "edit");
  const linkedTestsBySubject = new Map(
    linkedTests.map((row) => [row.subjectId, row._count._all]),
  );

  // The exams a combined result adds up, for the heading.
  const termPlan = resultTerms(exam);
  const termExams =
    termPlan.length > 0
      ? await prisma.exam.findMany({
          where: { projectId: project.id, id: { in: termPlan.map((term) => term.examId) } },
          select: { id: true, name: true },
        })
      : [];
  const termNames = new Map(termExams.map((term) => [term.id, term.name]));

  const enteredBySubject = new Map(
    markCounts.map((row) => [row.subjectId, row._count._all]),
  );
  // A subject taken by named students is marked for those students only.
  const rosterSize = (subjectId: string) => {
    const enrolled = enrollments.filter(
      (row) => row.subjectId === subjectId,
    ).length;
    return enrolled > 0 ? enrolled : students.length;
  };
  const round2 = (value: number) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  const closedFor = entryClosedReason(exam, session.role);

  const flagButton = (
    flag: string,
    current: boolean,
    labels: { on: string; off: string },
  ) => (
    <form action={toggleExamFlag}>
      <input type="hidden" name="examId" value={exam.id} />
      <input type="hidden" name="flag" value={flag} />
      <input type="hidden" name="value" value={current ? "false" : "true"} />
      <Button type="submit" variant="outline" size="sm">
        {flag.endsWith("Disabled") ? (
          current ? (
            <Unlock className="h-4 w-4" />
          ) : (
            <Lock className="h-4 w-4" />
          )
        ) : null}
        {current ? labels.on : labels.off}
      </Button>
    </form>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.name}
        description={[
          exam.resultSheetName
            ? `Printed as “${exam.resultSheetName}”`
            : null,
          exam.code,
          exam.class.name,
          exam.category === "MODEL_TEST" ? "Model test" : "Main exam",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {exam.isCombined ? null : (
              <Link href={`/marks?examId=${exam.id}`}>
                <Button>
                  <ClipboardList className="h-4 w-4" /> Mark entry
                </Button>
              </Link>
            )}
            <Link href={`/results?examId=${exam.id}`}>
              <Button variant="outline">
                <FileText className="h-4 w-4" /> Results
              </Button>
            </Link>
            <Link href={`/admit-cards?examId=${exam.id}`}>
              <Button variant="outline">
                <IdCard className="h-4 w-4" /> Admit cards
              </Button>
            </Link>
            {canEdit ? (
              <Link href={`/exams/${exam.id}/edit`}>
                <Button variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={exam.mainResultPublished ? "success" : "neutral"}>
          Result {exam.mainResultPublished ? "published" : "draft"}
        </Badge>
        <Badge tone={exam.entryDisabled ? "danger" : "info"}>
          Entry {exam.entryDisabled ? "disabled" : "open"}
        </Badge>
        {!exam.isVisible ? <Badge tone="warning">Hidden from lists</Badge> : null}
        <Badge tone="outline">
          {exam.startDate ? formatDate(exam.startDate) : "No date"}
          {exam.endDate ? ` – ${formatDate(exam.endDate)}` : ""}
        </Badge>
        <Badge tone="outline">
          {exam.closeDate
            ? `Mark entry closes ${formatDate(exam.closeDate)}`
            : "No entry deadline"}
        </Badge>
        <Badge tone="outline">{exam._count.marks} marks saved</Badge>
        {exam.isCombined ? (
          <Badge tone="info">
            Combined result of{" "}
            {termPlan
              .map((term) => `${termNames.get(term.examId) ?? "this exam"} [${term.weight}%]`)
              .join(" & ")}
          </Badge>
        ) : null}
      </div>

      {closedFor ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {closedFor} Administrators can still enter and correct marks.
        </p>
      ) : null}

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          {flagButton("entryDisabled", exam.entryDisabled, {
            on: "Enable mark entry",
            off: "Disable mark entry",
          })}
          {flagButton("classTestEntryDisabled", exam.classTestEntryDisabled, {
            on: "Enable class-test entry",
            off: "Disable class-test entry",
          })}
          {flagButton("mainResultPublished", exam.mainResultPublished, {
            on: "Unpublish result",
            off: "Publish result",
          })}
          {flagButton(
            "classTestResultPublished",
            exam.classTestResultPublished,
            {
              on: "Unpublish class-test result",
              off: "Publish class-test result",
            },
          )}
          <RegradeButton examId={exam.id} label="Re-grade whole exam" />
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Exam subjects</CardTitle>
          <p className="text-sm text-muted-foreground">
            Each subject carries its own components, pass rules and full marks.
            Changing them re-grades the marks already saved.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Subject</TH>
                <TH>Full mark</TH>
                <TH>Pass</TH>
                <TH>Passing type</TH>
                <TH>Marks entered</TH>
                <TH>Settings</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {exam.subjects.length === 0 ? (
                <EmptyRow colSpan={7} message="Add the first subject below." />
              ) : (
                exam.subjects.map((examSubject) => {
                  const roster = rosterSize(examSubject.subjectId);
                  const entered = enteredBySubject.get(examSubject.subjectId) ?? 0;
                  const inExam = new Set(
                    examSubject.components.map((component) => component.componentKey),
                  );
                  return (
                    <TR key={examSubject.id}>
                      <TD className="font-medium">
                        {examSubject.subject.name}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {examSubject.components
                            .map((component) => component.componentKey)
                            .join(", ") || "No components"}
                        </span>
                      </TD>
                      <TD>{Number(examSubject.fullMark)}</TD>
                      <TD>{Number(examSubject.overallPassMark)}</TD>
                      <TD>
                        {examSubject.passingType === "INDIVIDUAL"
                          ? "Each component"
                          : "Overall total"}
                      </TD>
                      <TD>
                        <span
                          className={
                            entered >= roster && roster > 0
                              ? "font-medium text-emerald-700"
                              : ""
                          }
                        >
                          {entered} / {roster}
                        </span>
                      </TD>
                      <TD>
                        {canEdit ? (
                          <ExamSubjectEditor
                            key={examSubject.components
                              .map((component) => component.id)
                              .join(",")}
                            examSubject={{
                              id: examSubject.id,
                              name: examSubject.subject.name,
                              fullMark: String(Number(examSubject.fullMark)),
                              overallPassMark: String(
                                Number(examSubject.overallPassMark),
                              ),
                              passingType: examSubject.passingType,
                              components: examSubject.components.map(
                                (component) => ({
                                  id: component.id,
                                  componentKey: component.componentKey,
                                  label: component.label,
                                  totalMark: String(Number(component.totalMark)),
                                  passMark: String(Number(component.passMark)),
                                  convertTo:
                                    component.convertTo == null
                                      ? null
                                      : String(Number(component.convertTo)),
                                  convertPass:
                                    component.convertPass == null
                                      ? null
                                      : String(Number(component.convertPass)),
                                  includeClassTest: component.includeClassTest,
                                }),
                              ),
                              addable: examSubject.subject.markingOptions
                                .filter((option) => !inExam.has(option.componentKey))
                                .map((option) => ({
                                  componentKey: option.componentKey,
                                  label: option.label,
                                  totalMark: String(Number(option.totalMark)),
                                  passMark: String(Number(option.passMark)),
                                })),
                            }}
                          />
                        ) : null}
                        {exam.isCombined ? null : (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer text-muted-foreground">
                            Class-test carry-over
                          </summary>
                          <div className="mt-2 space-y-2">
                            <p className="text-muted-foreground">
                              {(linkedTestsBySubject.get(examSubject.subjectId) ?? 0)} linked
                              class test{(linkedTestsBySubject.get(examSubject.subjectId) ?? 0) === 1 ? "" : "s"} ·{" "}
                              {carryPercent}% of each student&apos;s average goes into the
                              components flagged &ldquo;include class test&rdquo;. Only tests for
                              the student&apos;s group and section count, and an absence counts
                              as zero.
                            </p>
                            <CarryClassTestButton
                              examId={exam.id}
                              subjectId={examSubject.subjectId}
                              linkedTests={linkedTestsBySubject.get(examSubject.subjectId) ?? 0}
                              percent={carryPercent}
                            />
                            <Link
                              href="/settings#class-tests"
                              className="inline-block font-medium text-primary hover:underline"
                            >
                              Change the percentage in Settings
                            </Link>
                          </div>
                        </details>
                        )}
                      </TD>
                      <TD>
                        <div className="flex flex-col items-end gap-2">
                          {exam.isCombined ? null : (
                            <Link
                              href={`/marks?examId=${exam.id}&subjectId=${examSubject.subjectId}`}
                              className="text-sm font-medium text-primary hover:underline"
                            >
                              Enter marks
                            </Link>
                          )}
                          {canEdit ? (
                            <>
                              <RegradeButton
                                examId={exam.id}
                                subjectId={examSubject.subjectId}
                              />
                              {(markCounts.find((row) => row.subjectId === examSubject.subjectId)?._count._all ?? 0) > 0 ? (
                                <ConfirmForm
                                  action={deleteAllSubjectMarks}
                                  hidden={{ id: examSubject.id }}
                                  confirmText={`Delete every mark of ${examSubject.subject.name}? The subject and its settings stay.`}
                                  variant="ghost"
                                >
                                  Clear marks
                                </ConfirmForm>
                              ) : null}
                              <ConfirmForm
                                action={deleteExamSubject}
                                hidden={{ id: examSubject.id }}
                                confirmText={`Remove ${examSubject.subject.name} and all its marks from this exam?`}
                                variant="ghost"
                              >
                                Remove
                              </ConfirmForm>
                            </>
                          ) : null}
                        </div>
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a subject</CardTitle>
            <p className="text-sm text-muted-foreground">
              The subject&apos;s components are copied in. Marks convert to the
              full mark and pass at the overall pass mark.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {!exam.isCombined ? (
              <ExamSubjectTools
                examId={exam.id}
                className={exam.class.name}
                sources={sources}
              />
            ) : null}
            {availableSubjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                All subjects for this class are already in the exam.
              </p>
            ) : (
              <AddExamSubjectForm
                examId={exam.id}
                subjects={availableSubjects.map((subject) => ({
                  id: subject.id,
                  name: subject.name,
                  fullMark: round2(
                    subject.markingOptions.reduce(
                      (sum, option) =>
                        sum + money(option.convertTo ?? option.totalMark),
                      0,
                    ),
                  ),
                  passMark: round2(
                    subject.markingOptions.reduce(
                      (sum, option) =>
                        sum + money(option.convertPass ?? option.passMark),
                      0,
                    ),
                  ),
                }))}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
