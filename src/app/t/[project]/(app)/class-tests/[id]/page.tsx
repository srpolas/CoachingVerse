import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { ClassTestMarkForm } from "@/components/exams/class-test-mark-form";
import { prisma } from "@/lib/db";
import { classTestStudents } from "@/lib/class-tests";
import { entryClosedReason } from "@/lib/exam-entry";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { deleteClassTestMarks } from "@/server/actions/class-tests";
import { formatDate, money } from "@/lib/utils";

const GROUP_LABEL: Record<string, string> = {
  SCIENCE: "Science",
  HUMANITIES: "Humanities",
  BUSINESS_STUDIES: "Business studies",
};

export default async function ClassTestDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const test = await prisma.classTestExam.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: true,
      subject: true,
      house: true,
      mainExam: {
        select: { name: true, closeDate: true, classTestEntryDisabled: true },
      },
    },
  });
  if (!test) notFound();

  const [students, marks, canEditTest, canDeleteMarks] = await Promise.all([
    classTestStudents(project.id, test),
    prisma.classTestMark.findMany({
      where: { projectId: project.id, classTestExamId: test.id },
    }),
    canUser(session, "ClassTestExams", "edit"),
    canUser(session, "ClassTestMarks", "delete"),
  ]);
  const markMap = new Map(marks.map((mark) => [mark.studentId, mark]));

  // Entry follows the test's own switch and, when it feeds an exam, that
  // exam's lock and deadline.
  const closedReason = !test.status
    ? "This class test is disabled."
    : test.mainExam
      ? entryClosedReason(
          {
            entryDisabled: test.mainExam.classTestEntryDisabled,
            closeDate: test.mainExam.closeDate,
          },
          session.role,
        )
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={test.testName}
        description={[
          test.class.name,
          test.house?.name ?? "All sections",
          test.group ? (GROUP_LABEL[test.group] ?? test.group) : "All groups",
          test.subject.name,
        ].join(" · ")}
        actions={
          canEditTest ? (
            <Link href={`/class-tests/${test.id}/edit`}>
              <Button variant="outline">
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            </Link>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={test.status ? "success" : "danger"}>
          {test.status ? "Active" : "Disabled"}
        </Badge>
        <Badge tone="outline">Full mark {money(test.fullMark)}</Badge>
        <Badge tone="outline">Pass {money(test.passMark)}</Badge>
        {test.testDate ? (
          <Badge tone="outline">
            {formatDate(test.testDate)}
            {test.startTime ? ` · ${test.startTime}${test.endTime ? `–${test.endTime}` : ""}` : ""}
          </Badge>
        ) : null}
        {test.roomNo ? <Badge tone="outline">Room {test.roomNo}</Badge> : null}
        <Badge tone="outline">
          {marks.length} of {students.length} student{students.length === 1 ? "" : "s"} marked
        </Badge>
        {test.mainExam ? <Badge tone="info">Feeds {test.mainExam.name}</Badge> : null}
      </div>

      {closedReason ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {closedReason} Marks are shown read-only.
        </p>
      ) : null}

      <ClassTestMarkForm
        classTestExamId={test.id}
        fullMark={money(test.fullMark)}
        disabled={Boolean(closedReason)}
        students={students.map((student) => {
          const mark = markMap.get(student.id);
          return {
            id: student.id,
            code: student.code,
            name: student.name,
            roll: student.roll,
            marks: mark ? money(mark.marks) : null,
            isAbsent: mark?.isAbsent ?? false,
          };
        })}
      />

      {canDeleteMarks && marks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
          <p className="flex-1 text-muted-foreground">
            Remove every mark of this test. The test itself stays.
          </p>
          <ConfirmForm
            action={deleteClassTestMarks}
            hidden={{ id: test.id }}
            confirmText={`Delete all ${marks.length} mark(s) of ${test.testName}?`}
            variant="destructive"
          >
            Delete all marks
          </ConfirmForm>
        </div>
      ) : null}
    </div>
  );
}
