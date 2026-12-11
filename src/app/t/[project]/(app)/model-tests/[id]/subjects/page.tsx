import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { AddExamSubjectForm } from "@/components/exams/add-exam-subject-form";
import { ExamSubjectEditor } from "@/components/exams/exam-subject-editor";
import { ExamSubjectTools } from "@/components/exams/exam-subject-tools";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteExamSubject } from "@/server/actions/exams";

export const metadata = { title: "Model test subjects" };

export default async function ModelTestSubjectsPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null, category: "MODEL_TEST" },
    include: {
      class: { select: { name: true } },
      subjects: {
        include: {
          subject: {
            include: {
              markingOptions: { where: { status: true }, orderBy: { order: "asc" } },
            },
          },
          components: { orderBy: { order: "asc" } },
        },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!exam) notFound();

  const [availableSubjects, sources] = await Promise.all([
    prisma.subject.findMany({
      where: {
        projectId: project.id,
        classId: exam.classId,
        deletedAt: null,
        id: { notIn: exam.subjects.map((row) => row.subjectId) },
      },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
      include: { markingOptions: { where: { status: true }, orderBy: { order: "asc" } } },
    }),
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


  return (
    <div className="space-y-6">
      <PageHeader
        title={`Subjects of ${exam.name}`}
        description="Add subjects one by one, add every subject of the class, or copy them from another exam."
        actions={
          <Link href={`/model-tests/${exam.id}`}>
            <Button variant="outline">Back to the test</Button>
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Add subjects</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ExamSubjectTools
            examId={exam.id}
            className={exam.class.name}
            sources={sources}
          />
          <AddExamSubjectForm
            examId={exam.id}
            subjects={availableSubjects.map((subject) => ({
              id: subject.id,
              name: subject.name,
              fullMark: Number(
                subject.markingOptions.reduce(
                  (sum, option) => sum + Number(option.convertTo ?? option.totalMark),
                  0,
                ),
              ),
              passMark: Number(
                subject.markingOptions.reduce(
                  (sum, option) => sum + Number(option.convertPass ?? option.passMark),
                  0,
                ),
              ),
            }))}
          />
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Subject</TH>
            <TH>Components</TH>
            <TH>Full</TH>
            <TH>Pass</TH>
            <TH>Marks</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {exam.subjects.length === 0 ? (
            <EmptyRow colSpan={6} message="No subjects yet." />
          ) : (
            exam.subjects.map((examSubject) => (
              <TR key={examSubject.id}>
                <TD className="font-medium">
                  {examSubject.subject.name}
                  {examSubject.subject.code ? (
                    <span className="ml-1 text-xs text-muted-foreground">
                      {examSubject.subject.code}
                    </span>
                  ) : null}
                  <div className="mt-1">
                    <ExamSubjectEditor
                      key={examSubject.components.map((row) => row.id).join(",")}
                      examSubject={{
                        id: examSubject.id,
                        name: examSubject.subject.name,
                        fullMark: String(Number(examSubject.fullMark)),
                        overallPassMark: String(Number(examSubject.overallPassMark)),
                        passingType: examSubject.passingType,
                        components: examSubject.components.map((component) => ({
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
                        })),
                        addable: examSubject.subject.markingOptions
                          .filter(
                            (option) =>
                              !examSubject.components.some(
                                (component) => component.componentKey === option.componentKey,
                              ),
                          )
                          .map((option) => ({
                            componentKey: option.componentKey,
                            label: option.label,
                            totalMark: String(Number(option.totalMark)),
                            passMark: String(Number(option.passMark)),
                          })),
                      }}
                    />
                  </div>
                </TD>
                <TD className="align-top text-xs">
                  {examSubject.components.map((component) => component.label).join(", ") || "—"}
                </TD>
                <TD className="align-top">{Number(examSubject.fullMark)}</TD>
                <TD className="align-top">{Number(examSubject.overallPassMark)}</TD>
                <TD className="align-top">
                  <Link
                    href={`/marks?examId=${exam.id}&subjectId=${examSubject.subjectId}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Enter marks
                  </Link>
                </TD>
                <TD className="text-right align-top">
                  <ConfirmForm
                    action={deleteExamSubject}
                    hidden={{ id: examSubject.id }}
                    confirmText={`Remove ${examSubject.subject.name} and its marks from this test?`}
                    variant="ghost"
                  >
                    Remove
                  </ConfirmForm>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
