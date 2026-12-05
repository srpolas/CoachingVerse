import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList, FileText, IdCard, Lock, Unlock } from "lucide-react";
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
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { ExamSubjectEditor } from "@/components/exams/exam-subject-editor";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  applyClassTestMarks,
  deleteExamSubject,
  saveExamSubject,
  toggleExamFlag,
} from "@/server/actions/exams";
import { formatDate } from "@/lib/utils";

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: true,
      subjects: {
        include: {
          subject: true,
          components: { orderBy: { order: "asc" } },
          _count: { select: { components: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { marks: true, admitCards: true, routines: true } },
    },
  });
  if (!exam) notFound();

  const usedSubjects = new Set(exam.subjects.map((subject) => subject.subjectId));
  const availableSubjects = await prisma.subject.findMany({
    where: {
      projectId: project.id,
      classId: exam.classId,
      deletedAt: null,
      id: { notIn: [...usedSubjects] },
    },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.name}
        description={`${exam.code} · ${exam.class.name} · ${
          exam.category === "MODEL_TEST" ? "Model test" : "Main exam"
        }`}
        actions={
          <>
            <Link href={`/marks?examId=${exam.id}`}>
              <Button>
                <ClipboardList className="h-4 w-4" /> Mark entry
              </Button>
            </Link>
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
        <Badge tone="outline">
          {exam.startDate ? formatDate(exam.startDate) : "No date"}
          {exam.endDate ? ` – ${formatDate(exam.endDate)}` : ""}
        </Badge>
        <Badge tone="outline">{exam._count.marks} marks saved</Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        <form action={toggleExamFlag}>
          <input type="hidden" name="examId" value={exam.id} />
          <input type="hidden" name="flag" value="entryDisabled" />
          <input type="hidden" name="value" value={exam.entryDisabled ? "false" : "true"} />
          <Button type="submit" variant="outline" size="sm">
            {exam.entryDisabled ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {exam.entryDisabled ? "Enable mark entry" : "Disable mark entry"}
          </Button>
        </form>
        <form action={toggleExamFlag}>
          <input type="hidden" name="examId" value={exam.id} />
          <input type="hidden" name="flag" value="mainResultPublished" />
          <input type="hidden" name="value" value={exam.mainResultPublished ? "false" : "true"} />
          <Button type="submit" variant={exam.mainResultPublished ? "outline" : "default"} size="sm">
            {exam.mainResultPublished ? "Unpublish result" : "Publish result"}
          </Button>
        </form>
        <form action={toggleExamFlag}>
          <input type="hidden" name="examId" value={exam.id} />
          <input type="hidden" name="flag" value="classTestResultPublished" />
          <input
            type="hidden"
            name="value"
            value={exam.classTestResultPublished ? "false" : "true"}
          />
          <Button
            type="submit"
            variant={exam.classTestResultPublished ? "outline" : "outline"}
            size="sm"
          >
            {exam.classTestResultPublished
              ? "Unpublish class-test result"
              : "Publish class-test result"}
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exam subjects</CardTitle>
          <p className="text-sm text-muted-foreground">
            Each subject carries its own components, pass rules and full marks.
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
                <TH>Components</TH>
                <TH>Settings</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {exam.subjects.length === 0 ? (
                <EmptyRow colSpan={7} message="Add the first subject below." />
              ) : (
                exam.subjects.map((examSubject) => (
                  <TR key={examSubject.id}>
                    <TD className="font-medium">{examSubject.subject.name}</TD>
                    <TD>{Number(examSubject.fullMark)}</TD>
                    <TD>{Number(examSubject.overallPassMark)}</TD>
                    <TD>{examSubject.passingType}</TD>
                    <TD>
                      {examSubject.components
                        .map((component) => component.componentKey)
                        .join(", ") || "—"}
                    </TD>
                    <TD>
                      <ExamSubjectEditor
                        examSubject={{
                          id: examSubject.id,
                          name: examSubject.subject.name,
                          fullMark: String(Number(examSubject.fullMark)),
                          overallPassMark: String(
                            Number(examSubject.overallPassMark),
                          ),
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
                          })),
                        }}
                      />
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer text-muted-foreground">
                          Class-test carry-over
                        </summary>
                        <div className="mt-2">
                          <RecordForm
                            action={applyClassTestMarks}
                            submitLabel="Apply class-test marks"
                            hidden={{
                              examId: exam.id,
                              subjectId: examSubject.subjectId,
                            }}
                            fields={[
                              {
                                name: "percent",
                                label: "Percent of class-test average",
                                type: "number",
                                min: 1,
                                max: 100,
                                defaultValue: 100,
                              },
                            ]}
                          />
                        </div>
                      </details>
                    </TD>
                    <TD>
                      <div className="flex items-center justify-end gap-3">
                        <Link
                          href={`/marks?examId=${exam.id}&subjectId=${examSubject.subjectId}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Enter marks
                        </Link>
                        <ConfirmForm
                          action={deleteExamSubject}
                          hidden={{ id: examSubject.id }}
                          confirmText={`Remove ${examSubject.subject.name} and all its marks from this exam?`}
                          variant="ghost"
                        >
                          Remove
                        </ConfirmForm>
                      </div>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add a subject</CardTitle>
        </CardHeader>
        <CardContent>
          {availableSubjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              All subjects for this class are already in the exam.
            </p>
          ) : (
            <RecordForm
              action={saveExamSubject}
              submitLabel="Add subject"
              hidden={{ examId: exam.id }}
              fields={[
                {
                  name: "subjectId",
                  label: "Subject",
                  type: "select",
                  required: true,
                  options: availableSubjects.map((subject) => ({
                    value: subject.id,
                    label: subject.name,
                  })),
                },
                { name: "fullMark", label: "Full mark", type: "number", defaultValue: 100 },
                { name: "overallPassMark", label: "Overall pass mark", type: "number", defaultValue: 33 },
                {
                  name: "passingType",
                  label: "Passing type",
                  type: "select",
                  defaultValue: "OVERALL",
                  options: [
                    { value: "OVERALL", label: "Overall total" },
                    { value: "INDIVIDUAL", label: "Each component" },
                  ],
                },
              ]}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
