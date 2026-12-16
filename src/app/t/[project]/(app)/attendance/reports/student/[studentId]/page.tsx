import { notFound } from "next/navigation";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { addDays, calendarDate, formatDate, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Student attendance" };

export default async function StudentAttendanceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string; studentId: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { project: slug, studentId } = await params;
  const { from = "", to = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      projectId: project.id,
      deletedAt: null,
      ...(classScope ? { classId: { in: classScope } } : {}),
    },
    select: {
      id: true,
      name: true,
      code: true,
      roll: true,
      house: { select: { name: true } },
      class: { select: { name: true } },
    },
  });
  if (!student) notFound();

  const today = calendarDate();
  const dayFrom = parseCalendarDate(from) ?? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const dayTo = addDays(parseCalendarDate(to) ?? today, 1);

  const records = await prisma.attendance.findMany({
    where: {
      projectId: project.id,
      studentId: student.id,
      date: { gte: dayFrom, lt: dayTo },
    },
    orderBy: [{ date: "asc" }, { period: "asc" }],
  });
  // Attendance keeps the subject by id; read the names in one query.
  const subjectNames = new Map(
    (
      await prisma.subject.findMany({
        where: {
          projectId: project.id,
          id: { in: records.map((record) => record.subjectId).filter((id): id is string => Boolean(id)) },
        },
        select: { id: true, name: true },
      })
    ).map((subject) => [subject.id, subject.name]),
  );
  const counts = records.reduce(
    (acc, record) => {
      acc[record.status] = (acc[record.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const marked = records.length;
  const pct =
    marked === 0
      ? 0
      : Math.round((((counts.PRESENT ?? 0) + (counts.LATE ?? 0)) / marked) * 100);

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`${student.name} · attendance`}
          description={`${student.code} · Roll ${student.roll} · ${student.class.name} · ${student.house.name}`}
          actions={
            <>
              <Link href={`/attendance/reports?classId=&type=STUDENT`}>
                <Button variant="outline">Back to reports</Button>
              </Link>
              <PrintButton />
            </>
          }
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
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

      {records.length === 0 ? (
        <EmptyState
          title="No attendance in this range"
          description="Choose another date range, or mark the student's attendance first."
        />
      ) : (
        <>
          <PageSetup size="A4 portrait" margin="12mm" />
          <div className="print-sheet mx-auto max-w-[180mm]">
            <div className="border-b-2 border-slate-800 pb-2 text-center text-slate-900">
              <p className="text-lg font-bold uppercase">
                {project.settings?.orgName ?? project.name}
              </p>
              <p className="text-sm font-semibold">Attendance of {student.name}</p>
              <p className="text-xs">
                {student.code} · {student.class.name} · {student.house.name} ·{" "}
                {dayFrom.toISOString().slice(0, 10)} to {addDays(dayTo, -1).toISOString().slice(0, 10)}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-4 text-sm">
              <span>Present: {counts.PRESENT ?? 0}</span>
              <span>Absent: {counts.ABSENT ?? 0}</span>
              <span>Late: {counts.LATE ?? 0}</span>
              <span>Leave: {counts.LEAVE ?? 0}</span>
              <span className="font-semibold">Attendance: {pct}%</span>
            </div>
            <table className="print-table mt-3 w-full text-sm">
              <thead>
                <tr>
                  <th className="w-28">Date</th>
                  <th className="text-left">Subject / period</th>
                  <th className="w-24">In</th>
                  <th className="w-24">Out</th>
                  <th className="w-24">Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>{formatDate(record.date)}</td>
                    <td className="text-left">
                      {record.subjectId ? (subjectNames.get(record.subjectId) ?? "Subject") : "Whole day"}
                      {record.period ? ` · period ${record.period}` : ""}
                    </td>
                    <td>{record.inTime ?? "—"}</td>
                    <td>{record.outTime ?? "—"}</td>
                    <td>{record.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
