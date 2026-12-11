import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Plus, Printer } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { ClassTestTabs, classTestQuery } from "@/components/exams/class-test-tabs";
import {
  ClassTestRoutineTable,
  type RoutineRow,
} from "@/components/exams/class-test-routine-table";
import { prisma } from "@/lib/db";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { filterStudents, takesSubject } from "@/lib/exam-sheets";
import { toDateInputValue } from "@/lib/utils";

export const metadata = { title: "Class test routine" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
};

export default async function ClassTestRoutinesPage({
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
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const ready = Boolean(classId && examId);
  const data = ready
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  // An exam of another class or institution must not open.
  if (ready && !data) notFound();

  const testIds = data?.tests.map((test) => test.id) ?? [];
  const [teacherRows, enteredRows] = await Promise.all([
    prisma.teacher.findMany({
      where: { projectId: project.id },
      select: { id: true, name: true },
    }),
    testIds.length > 0
      ? prisma.classTestMark.groupBy({
          by: ["classTestExamId"],
          where: { projectId: project.id, classTestExamId: { in: testIds } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);
  const teacherName = new Map(teacherRows.map((row) => [row.id, row.name]));
  const entered = new Map(
    enteredRows.map((row) => [row.classTestExamId, row._count._all] as const),
  );

  const rows: RoutineRow[] = (data?.tests ?? []).map((test) => {
    const roster = data
      ? filterStudents(data.students, { houseId: test.houseId, group: test.group }).filter(
          (student) => takesSubject(student, test.subjectId),
        ).length
      : 0;
    return {
      id: test.id,
      subjectName: test.subjectName,
      subjectCode: test.subjectCode,
      testName: test.testName,
      testDate: toDateInputValue(test.testDate),
      startTime: test.startTime,
      endTime: test.endTime,
      roomNo: test.roomNo,
      fullMark: String(test.fullMark),
      teacherNames: test.teacherIds
        .map((id) => teacherName.get(id) ?? "")
        .filter(Boolean)
        .join(", "),
      entered: entered.get(test.id) ?? 0,
      roster,
      status: test.status,
      editHref: `/class-tests/${test.id}/edit`,
    };
  });

  const keep = classTestQuery({ classId, examId, houseId, suffix });
  const schedule = classId && examId ? `/class-tests/routines/schedule?classId=${classId}&examId=${examId}` : "/class-tests/routines/schedule";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Class test routine"
        description="Dates, times and rooms of the class tests that feed an exam. Change one in place, or schedule a whole routine."
        actions={
          <>
            <Link href={schedule}>
              <Button variant="outline">
                <CalendarPlus className="h-4 w-4" /> Schedule a routine
              </Button>
            </Link>
            <Link href="/class-tests/new">
              <Button variant="outline">
                <Plus className="h-4 w-4" /> New class test
              </Button>
            </Link>
            {rows.length > 0 ? (
              <Link href={`/class-tests/routines/print${keep}`}>
                <Button>
                  <Printer className="h-4 w-4" /> Print routine
                </Button>
              </Link>
            ) : null}
          </>
        }
      />
      <div className="no-print space-y-4">
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Show routine"
        />
        <ClassTestTabs active="routine" query={{ classId, examId, houseId, suffix }} />
      </div>

      {ready ? (
        <ClassTestRoutineTable rows={rows} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Choose a class and an exam to see its class tests.
        </p>
      )}
    </div>
  );
}
