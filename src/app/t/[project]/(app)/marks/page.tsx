import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { MarkEntryForm } from "@/components/exams/mark-entry-form";
import { RegradeButton } from "@/components/exams/regrade-button";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { entryClosedReason } from "@/lib/exam-entry";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Mark entry" };

export default async function MarksPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string; subjectId?: string }>;
}) {
  const slug = (await params).project;
  const { examId = "", subjectId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const classScope = await userClassScope(session);

  // Teachers only see exams and subjects they teach; a class scope on the
  // account narrows the classes either way.
  let allowedSubjectIds: string[] | null = null;
  let allowedClassIds: string[] | null = classScope;
  if (session.role === "TEACHER") {
    const user = await prisma.user.findFirst({
      where: { id: session.sub, projectId: project.id },
      select: { teacherId: true },
    });
    const assignments = user?.teacherId
      ? await prisma.subjectTeacher.findMany({
          where: { projectId: project.id, teacherId: user.teacherId },
          select: { subjectId: true, subject: { select: { classId: true } } },
        })
      : [];
    allowedSubjectIds = assignments.map((row) => row.subjectId);
    const taughtClasses = [...new Set(assignments.map((row) => row.subject.classId))];
    allowedClassIds = classScope
      ? taughtClasses.filter((id) => classScope.includes(id))
      : taughtClasses;
  }

  const exams = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      // A combined result is calculated from other exams, not entered.
      isCombined: false,
      ...(allowedClassIds ? { classId: { in: allowedClassIds } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { class: { select: { name: true } } },
  });

  const selectedExam = exams.find((exam) => exam.id === examId);
  const examSubjects = selectedExam
    ? await prisma.examSubject.findMany({
        where: {
          projectId: project.id,
          examId: selectedExam.id,
          ...(allowedSubjectIds ? { subjectId: { in: allowedSubjectIds } } : {}),
        },
        include: { subject: true },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const selected = examSubjects.find(
    (examSubject) => examSubject.subjectId === subjectId,
  );

  if (!selectedExam || !selected) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Mark entry"
          description="Pick an exam and subject to open the keyboard-friendly mark sheet."
        />
        <form method="get" className="flex flex-wrap items-center gap-2">
          <Select name="examId" defaultValue={examId} className="w-72">
            <option value="">Select an exam</option>
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.class.name} — {exam.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Continue
          </Button>
        </form>
        {selectedExam ? (
          <form method="get" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="examId" value={selectedExam.id} />
            <Select name="subjectId" className="w-72">
              <option value="">Select a subject</option>
              {examSubjects.map((examSubject) => (
                <option key={examSubject.id} value={examSubject.subjectId}>
                  {examSubject.subject.name}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">
              Open mark sheet
            </Button>
          </form>
        ) : null}
      </div>
    );
  }

  const [examSubject, students, enrollments, marks] = await Promise.all([
    prisma.examSubject.findFirst({
      where: {
        projectId: project.id,
        examId: selectedExam.id,
        subjectId: selected.subjectId,
      },
      include: {
        components: { orderBy: { order: "asc" } },
        subject: true,
      },
    }),
    prisma.student.findMany({
      where: {
        projectId: project.id,
        classId: selectedExam.classId,
        deletedAt: null,
      },
      include: { subjects: true },
      orderBy: { roll: "asc" },
    }),
    prisma.studentSubject.findMany({
      where: { projectId: project.id, subjectId: selected.subjectId },
      select: { studentId: true },
    }),
    prisma.examMark.findMany({
      where: {
        projectId: project.id,
        examId: selectedExam.id,
        subjectId: selected.subjectId,
      },
      include: { details: true },
    }),
  ]);

  if (!examSubject) notFound();

  const enrolled = new Set(enrollments.map((row) => row.studentId));
  const visibleStudents =
    enrollments.length > 0
      ? students.filter((student) => enrolled.has(student.id))
      : students;

  const markByStudent = new Map(marks.map((mark) => [mark.studentId, mark]));

  const rows = visibleStudents.map((student) => {
    const mark = markByStudent.get(student.id);
    const values: Record<string, number | null> = {};
    for (const component of examSubject.components) {
      const detail = mark?.details.find(
        (row) => row.componentKey === component.componentKey,
      );
      values[component.componentKey] = detail?.marks == null ? null : money(detail.marks);
    }
    return {
      id: student.id,
      code: student.code,
      name: student.name,
      roll: student.roll,
      isAbsent: mark?.isAbsent ?? false,
      marks: values,
    };
  });

  const closedFor = entryClosedReason(selectedExam, session.role);
  const enteredCount = rows.filter(
    (row) => row.isAbsent || Object.values(row.marks).some((value) => value != null),
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${selectedExam.name} — ${examSubject.subject.name}`}
        description={`${selectedExam.class.name} · Full mark ${Number(
          examSubject.fullMark,
        )} · Pass ${Number(examSubject.overallPassMark)} · ${enteredCount} of ${
          rows.length
        } students entered`}
        actions={
          <>
            <RegradeButton
              examId={selectedExam.id}
              subjectId={selected.subjectId}
            />
            <a href={`/exams/${selectedExam.id}`}>
              <Button variant="outline">Back to exam</Button>
            </a>
          </>
        }
      />
      <form method="get" className="flex flex-wrap items-center gap-2 text-sm">
        <Select name="examId" defaultValue={selectedExam.id} className="w-64">
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.class.name} — {exam.name}
            </option>
          ))}
        </Select>
        <Select name="subjectId" defaultValue={selected.subjectId} className="w-56">
          {examSubjects.map((examSubject) => (
            <option key={examSubject.id} value={examSubject.subjectId}>
              {examSubject.subject.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline" size="sm">
          Switch
        </Button>
        {selectedExam.closeDate ? (
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            Entry closes {formatDate(selectedExam.closeDate)}
          </span>
        ) : null}
      </form>
      {closedFor ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {closedFor} Marks are shown read-only.
        </p>
      ) : null}
      <MarkEntryForm
        examId={selectedExam.id}
        subjectId={selected.subjectId}
        components={examSubject.components.map((component) => ({
          key: component.componentKey,
          label: component.label,
          totalMark: Number(component.totalMark),
          passMark: Number(component.passMark),
          convertTo:
            component.convertTo == null ? null : Number(component.convertTo),
        }))}
        students={rows}
        disabled={Boolean(closedFor)}
      />
    </div>
  );
}
