import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { ClassTestScheduleForm } from "@/components/exams/class-test-schedule-form";
import { prisma } from "@/lib/db";
import { classTestOptions } from "@/lib/class-test-options";
import { testSuffix } from "@/lib/class-test-reports";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { calendarDateInput, toDateInputValue } from "@/lib/utils";

export const metadata = { title: "Schedule a class test routine" };

type Query = { classId?: string; examId?: string; houseId?: string; suffix?: string };

export default async function ClassTestSchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "", houseId = "", suffix = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const exam = options.exams.find((row) => row.id === examId && row.classId === classId);
  const ready = Boolean(classId && examId);
  if (examId && !exam) notFound();

  const sections = options.sections.filter((section) => section.classId === classId);
  const today = calendarDateInput();

  const [subjects, tests, teachers] = await Promise.all([
    ready
      ? prisma.subject.findMany({
          where: { projectId: project.id, classId, deletedAt: null, status: true },
          select: { id: true, name: true, code: true },
          orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        })
      : Promise.resolve([]),
    ready
      ? prisma.classTestExam.findMany({
          where: { projectId: project.id, classId, mainExamId: examId, deletedAt: null },
          select: {
            id: true,
            subjectId: true,
            testName: true,
            houseId: true,
            testDate: true,
            startTime: true,
            endTime: true,
            roomNo: true,
            teacherId: true,
            fullMark: true,
            passMark: true,
          },
        })
      : Promise.resolve([]),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const nameOf = new Map(subjects.map((subject) => [subject.id, subject.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schedule a class test routine"
        description="One row per subject: tick the subjects, give the dates, and save the whole routine at once."
      />
      <div className="no-print space-y-4">
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Open the grid"
          showSuffix={false}
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Routine name
            <input
              name="suffix"
              defaultValue={suffix || "CT-1"}
              placeholder="CT-1"
              className="h-10 w-32 rounded-lg border border-input bg-background px-3 text-sm"
            />
          </label>
        </ClassTestFilters>
        <ClassTestTabs active="routine" query={{ classId, examId, houseId, suffix }} />
      </div>

      {ready ? (
        <ClassTestScheduleForm
          classId={classId}
          examId={examId}
          sections={options.sections
            .filter((section) => section.classId === classId)
            .map((section) => ({ id: section.id, name: section.label }))}
          teachers={teachers.map((teacher) => ({ id: teacher.id, label: teacher.name }))}
          houseId={houseId}
          suffix={suffix || "CT-1"}
          teacherLocked={session.role === "TEACHER"}
          seeds={subjects.map((subject) => {
            // The test this row already has under this name in this section.
            const existing = tests.find(
              (test) =>
                test.subjectId === subject.id &&
                (test.houseId ?? null) === (houseId || null) &&
                testSuffix(test.testName, subject.name).toLowerCase() ===
                  (suffix || "CT-1").toLowerCase(),
            );
            return {
              subjectId: subject.id,
              name: subject.name,
              code: subject.code,
              testDate: existing ? toDateInputValue(existing.testDate) : today,
              startTime: existing?.startTime ?? "10:00",
              endTime: existing?.endTime ?? "10:45",
              roomNo: existing?.roomNo ?? "",
              teacherId: existing?.teacherId ?? "",
              fullMark: existing ? String(Number(existing.fullMark)) : "20",
              passMark: existing ? String(Number(existing.passMark)) : "8",
              existingTestId: existing?.id ?? "",
            };
          })}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Choose a class and an exam to open the routine grid.
        </p>
      )}

      <div className="no-print">
        <Link href={`/class-tests/routines?classId=${classId}&examId=${examId}`}>
          <Button variant="ghost">Back to the routine</Button>
        </Link>
      </div>
    </div>
  );
}
