import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";
import { AttendanceGrid } from "@/components/attendance/attendance-grid";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { classTestStudents } from "@/lib/class-tests";
import { calendarDateInput, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Subject attendance" };

type Query = {
  classId?: string;
  subjectId?: string;
  houseId?: string;
  group?: string;
  date?: string;
  period?: string;
};

export default async function SubjectAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    classId = "",
    subjectId = "",
    houseId = "",
    group = "",
    date = calendarDateInput(),
    period = "",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const classes = await prisma.class.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      ...(classScope ? { id: { in: classScope } } : {}),
    },
    orderBy: { numericalOrder: "asc" },
    select: { id: true, name: true },
  });
  const selectedClass = classes.find((cls) => cls.id === classId);
  const sections = selectedClass
    ? await prisma.house.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null },
        orderBy: { order: "asc" },
        select: { id: true, name: true },
      })
    : [];
  const subjects = selectedClass
    ? await prisma.subject.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null, status: true },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      })
    : [];
  // A subject of another class falls back to the first one listed.
  const subject = subjects.find((row) => row.id === subjectId) ?? subjects[0] ?? null;
  const day = parseCalendarDate(date) ?? parseCalendarDate(calendarDateInput());

  const roster =
    selectedClass && subject && day
      ? await classTestStudents(project.id, {
          classId: selectedClass.id,
          houseId: houseId || null,
          group: group ? (group as "SCIENCE" | "HUMANITIES" | "BUSINESS_STUDIES") : null,
          subjectId: subject.id,
        })
      : [];
  const existing =
    selectedClass && subject && day
      ? await prisma.attendance.findMany({
          where: {
            projectId: project.id,
            classId: selectedClass.id,
            subjectId: subject.id,
            date: day,
            period: Number(period) || null,
          },
          select: { studentId: true, status: true, inTime: true, outTime: true },
        })
      : [];
  const statusOf = new Map(existing.map((row) => [row.studentId, row.status]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subject attendance"
        description="Take attendance for one subject period. Each period is kept apart from the daily attendance."
      />
      <div className="no-print space-y-4">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Class
            <Select name="classId" defaultValue={classId} required className="w-36">
              <option value="">Select a class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Subject
            <Select name="subjectId" defaultValue={subject?.id ?? ""} className="w-44">
              {subjects.length === 0 ? <option value="">No subjects</option> : null}
              {subjects.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Section
            <Select name="houseId" defaultValue={houseId} className="w-36">
              <option value="">All sections</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Group
            <Select name="group" defaultValue={group} className="w-40">
              <option value="">All groups</option>
              <option value="SCIENCE">Science</option>
              <option value="HUMANITIES">Humanities</option>
              <option value="BUSINESS_STUDIES">Business studies</option>
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Date
            <Input name="date" type="date" defaultValue={date} className="w-40" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Period
            <Input
              name="period"
              type="number"
              min={1}
              max={12}
              defaultValue={period}
              placeholder="1"
              className="w-24"
            />
          </label>
          <Button type="submit" variant="outline">
            Load
          </Button>
        </form>
        <AttendanceTabs active="/attendance/subjects" />
      </div>

      {!classId ? (
        <EmptyState title="Choose a class" description="Pick a class to take its subject attendance." />
      ) : !subject ? (
        <EmptyState title="No subjects" description="This class has no active subject yet." />
      ) : day && roster.length > 0 ? (
        <>
          <p className="text-sm text-muted-foreground">
            {subject.name} · {date}
            {period ? ` · period ${period}` : ""} · {roster.length} students
          </p>
          <AttendanceGrid
            classId={classId}
            date={date}
            subjectId={subject.id}
            period={Number(period) || null}
            students={roster.map((student) => ({
              id: student.id,
              code: student.code,
              name: student.name,
              roll: student.roll,
              status: statusOf.get(student.id) ?? "PRESENT",
            }))}
          />
        </>
      ) : (
        <EmptyState title="No students" description="No active student matches these filters." />
      )}
    </div>
  );
}
