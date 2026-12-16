import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { addDays, calendarDate, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Subject attendance report" };

type Query = {
  classId?: string;
  subjectId?: string;
  houseId?: string;
  from?: string;
  to?: string;
};

export default async function SubjectAttendanceReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", subjectId = "", houseId = "", from = "", to = "" } =
    await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const today = calendarDate();
  const dayFrom = parseCalendarDate(from) ?? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const dayTo = addDays(parseCalendarDate(to) ?? today, 1);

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
  const subjects = selectedClass
    ? await prisma.subject.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null, status: true },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      })
    : [];
  const sections = selectedClass
    ? await prisma.house.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null },
        orderBy: { order: "asc" },
        select: { id: true, name: true },
      })
    : [];

  const [students, records] =
    selectedClass
      ? await Promise.all([
          prisma.student.findMany({
            where: {
              projectId: project.id,
              classId: selectedClass.id,
              status: "ACTIVE",
              deletedAt: null,
              ...(houseId ? { houseId } : {}),
            },
            select: { id: true, name: true, code: true, roll: true },
            orderBy: { roll: "asc" },
          }),
          prisma.attendance.findMany({
            where: {
              projectId: project.id,
              classId: selectedClass.id,
              subjectId: subjectId ? subjectId : { not: null },
              date: { gte: dayFrom, lt: dayTo },
            },
            select: { studentId: true, status: true },
          }),
        ])
      : [[], []];

  const counts = new Map<string, Record<string, number>>();
  for (const record of records) {
    const row = counts.get(record.studentId) ?? {
      PRESENT: 0,
      ABSENT: 0,
      LATE: 0,
      LEAVE: 0,
    };
    row[record.status] = (row[record.status] ?? 0) + 1;
    counts.set(record.studentId, row);
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Subject attendance report"
          description="How many periods of a subject each student attended in a date range."
          actions={selectedClass ? <PrintButton /> : undefined}
        />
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
            <Select name="subjectId" defaultValue={subjectId} className="w-44">
              <option value="">Every subject</option>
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
            From
            <Input name="from" type="date" defaultValue={from} className="w-40" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            To
            <Input name="to" type="date" defaultValue={to} className="w-40" />
          </label>
          <Button type="submit" variant="outline">
            Show
          </Button>
        </form>
        <AttendanceTabs active="/attendance/reports" />
      </div>

      {!selectedClass ? (
        <EmptyState title="Choose a class" description="Pick a class to see its subject attendance." />
      ) : students.length === 0 ? (
        <EmptyState title="No students" description="No active student matches this class and section." />
      ) : (
        <>
          <PageSetup size="A4 portrait" margin="12mm" />
          <div className="print-sheet mx-auto max-w-[180mm]">
            <div className="border-b-2 border-slate-800 pb-2 text-center text-slate-900">
              <p className="text-lg font-bold uppercase">
                {project.settings?.orgName ?? project.name}
              </p>
              <p className="text-sm font-semibold">Subject attendance · {selectedClass.name}</p>
              <p className="text-xs">
                {dayFrom.toISOString().slice(0, 10)} to {addDays(dayTo, -1).toISOString().slice(0, 10)}
                {subjectId ? ` · ${subjects.find((row) => row.id === subjectId)?.name ?? ""}` : ""}
              </p>
            </div>
            <table className="print-table mt-3 w-full text-sm">
              <thead>
                <tr>
                  <th className="w-10">Roll</th>
                  <th className="text-left">Student</th>
                  <th className="w-16">Present</th>
                  <th className="w-16">Absent</th>
                  <th className="w-14">Late</th>
                  <th className="w-14">Leave</th>
                  <th className="w-16">Marked</th>
                  <th className="w-16">%</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const row = counts.get(student.id) ?? {
                    PRESENT: 0,
                    ABSENT: 0,
                    LATE: 0,
                    LEAVE: 0,
                  };
                  const marked =
                    (row.PRESENT ?? 0) + (row.ABSENT ?? 0) + (row.LATE ?? 0) + (row.LEAVE ?? 0);
                  const pct = marked === 0 ? 0 : Math.round((((row.PRESENT ?? 0) + (row.LATE ?? 0)) / marked) * 100);
                  return (
                    <tr key={student.id}>
                      <td className="text-center">{student.roll}</td>
                      <td className="text-left">{student.name}</td>
                      <td className="text-center">{row.PRESENT ?? 0}</td>
                      <td className="text-center">{row.ABSENT ?? 0}</td>
                      <td className="text-center">{row.LATE ?? 0}</td>
                      <td className="text-center">{row.LEAVE ?? 0}</td>
                      <td className="text-center">{marked}</td>
                      <td className="text-center">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
