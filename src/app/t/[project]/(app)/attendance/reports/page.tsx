import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  addDays,
  calendarDate,
  calendarDateInput,
  money,
  parseCalendarDate,
} from "@/lib/utils";

export const metadata = { title: "Attendance reports" };

type PersonRow = {
  id: string;
  name: string;
  code: string;
  roll?: number;
  houseName?: string;
};

type Counts = { present: number; absent: number; late: number; leave: number; total: number };

const EMPTY: Counts = { present: 0, absent: 0, late: 0, leave: 0, total: 0 };

function tally(records: Array<{ personId: string; status: string }>) {
  const map = new Map<string, Counts>();
  for (const record of records) {
    const entry = { ...(map.get(record.personId) ?? EMPTY) };
    entry.total += 1;
    if (record.status === "PRESENT") entry.present += 1;
    else if (record.status === "ABSENT") entry.absent += 1;
    else if (record.status === "LATE") entry.late += 1;
    else if (record.status === "LEAVE") entry.leave += 1;
    map.set(record.personId, entry);
  }
  return map;
}

export default async function AttendanceReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    from?: string;
    to?: string;
    type?: string;
  }>;
}) {
  const slug = (await params).project;
  const now = new Date();
  const firstOfMonth = calendarDateInput(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const {
    classId = "",
    from = firstOfMonth,
    to = calendarDateInput(now),
    type = "STUDENT",
  } = await searchParams;
  const reportType = ["STUDENT", "TEACHER", "STAFF"].includes(type) ? type : "STUDENT";

  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const [classes, settings] = await Promise.all([
    prisma.class.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(classScope ? { id: { in: classScope } } : {}),
      },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
  ]);
  const selectedClass = classes.find((cls) => cls.id === classId);

  // Date-only columns hold whole days, so the range runs up to the day after.
  const fromDate = parseCalendarDate(from) ?? calendarDate(now);
  const toDate = addDays(parseCalendarDate(to) ?? fromDate, 1);

  let people: PersonRow[] = [];
  let records: Array<{ personId: string; status: string }> = [];

  if (reportType === "STUDENT" && selectedClass) {
    const [students, rows] = await Promise.all([
      prisma.student.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null },
        include: { house: { select: { name: true } } },
        orderBy: { roll: "asc" },
      }),
      prisma.attendance.findMany({
        where: {
          projectId: project.id,
          classId: selectedClass.id,
          subjectId: null,
          date: { gte: fromDate, lt: toDate },
        },
        select: { studentId: true, status: true },
      }),
    ]);
    people = students.map((student) => ({
      id: student.id,
      name: student.name,
      code: student.code,
      roll: student.roll,
      houseName: student.house.name,
    }));
    records = rows.map((row) => ({ personId: row.studentId, status: row.status }));
  } else if (reportType === "TEACHER") {
    const [teachers, rows] = await Promise.all([
      prisma.teacher.findMany({
        where: { projectId: project.id, deletedAt: null },
        orderBy: { name: "asc" },
      }),
      prisma.teacherAttendance.findMany({
        where: { projectId: project.id, date: { gte: fromDate, lt: toDate } },
        select: { teacherId: true, status: true },
      }),
    ]);
    people = teachers.map((teacher) => ({
      id: teacher.id,
      name: teacher.name,
      code: teacher.code,
    }));
    records = rows.map((row) => ({ personId: row.teacherId, status: row.status }));
  } else if (reportType === "STAFF") {
    const [staff, rows] = await Promise.all([
      prisma.staff.findMany({
        where: { projectId: project.id, deletedAt: null },
        orderBy: { name: "asc" },
      }),
      prisma.staffAttendance.findMany({
        where: { projectId: project.id, date: { gte: fromDate, lt: toDate } },
        select: { staffId: true, status: true },
      }),
    ]);
    people = staff.map((member) => ({
      id: member.id,
      name: member.name,
      code: member.code,
    }));
    records = rows.map((row) => ({ personId: row.staffId, status: row.status }));
  }

  const counts = tally(records);
  const collegiate = Number(settings?.collegiatePct ?? 75);
  const nonCollegiate = Number(settings?.nonCollegiatePct ?? 60);

  const needsClass = reportType === "STUDENT" && !selectedClass;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance report"
        description={`Collegiate ≥ ${collegiate}% · Non-collegiate ≥ ${nonCollegiate}%.`}
        actions={<PrintButton />}
      />
      <AttendanceTabs active="/attendance/reports" />

      <form method="get" className="no-print flex flex-wrap items-end gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Report</label>
          <Select name="type" defaultValue={reportType} className="w-40">
            <option value="STUDENT">Students</option>
            <option value="TEACHER">Teachers</option>
            <option value="STAFF">Staff</option>
          </Select>
        </div>
        {reportType === "STUDENT" ? (
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Class</label>
            <Select name="classId" defaultValue={classId} className="w-44">
              <option value="">Select class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">From</label>
          <Input name="from" type="date" defaultValue={from} className="w-44" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">To</label>
          <Input name="to" type="date" defaultValue={to} className="w-44" />
        </div>
        <Button type="submit" variant="outline">
          Generate
        </Button>
      </form>

      <div className="no-print flex flex-wrap gap-3 text-sm">
        <a
          href={`/attendance/reports/monthly?classId=${classId}`}
          className="rounded-lg border border-border bg-background px-3 py-2 font-medium hover:bg-muted"
        >
          Monthly sheet
        </a>
        <a
          href={`/attendance/reports/subjects?classId=${classId}&from=${from}&to=${to}`}
          className="rounded-lg border border-border bg-background px-3 py-2 font-medium hover:bg-muted"
        >
          Subject-wise report
        </a>
      </div>

      {needsClass ? (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Select a class to generate the attendance report.
        </p>
      ) : (
        <Table>
          <THead>
            <TR>
              {reportType === "STUDENT" ? (
                <>
                  <TH>Roll</TH>
                  <TH>Student</TH>
                  <TH>Section</TH>
                </>
              ) : (
                <>
                  <TH>Code</TH>
                  <TH>Name</TH>
                </>
              )}
              <TH>Present</TH>
              <TH>Late</TH>
              <TH>Leave</TH>
              <TH>Absent</TH>
              <TH>Days</TH>
              <TH>%</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {people.length === 0 ? (
              <EmptyRow
                colSpan={reportType === "STUDENT" ? 10 : 9}
                message="No records for this selection."
              />
            ) : (
              people.map((person) => {
                const entry = counts.get(person.id) ?? EMPTY;
                const pct =
                  entry.total > 0
                    ? Math.round(((entry.present + entry.late) / entry.total) * 10000) / 100
                    : 0;
                const status =
                  entry.total === 0
                    ? "No records"
                    : pct >= collegiate
                      ? "Collegiate"
                      : pct >= nonCollegiate
                        ? "Non-collegiate"
                        : "Discollegiate";
                return (
                  <TR key={person.id}>
                    {reportType === "STUDENT" ? (
                      <>
                        <TD>{person.roll}</TD>
                        <TD className="font-medium">
                          <a
                            href={`/attendance/reports/student/${person.id}?from=${from}&to=${to}`}
                            className="text-primary hover:underline"
                          >
                            {person.name}
                          </a>
                        </TD>
                        <TD>{person.houseName ?? "—"}</TD>
                      </>
                    ) : (
                      <>
                        <TD className="font-mono text-xs">{person.code}</TD>
                        <TD className="font-medium">{person.name}</TD>
                      </>
                    )}
                    <TD>{entry.present}</TD>
                    <TD>{entry.late}</TD>
                    <TD>{entry.leave}</TD>
                    <TD>{entry.absent}</TD>
                    <TD>{entry.total}</TD>
                    <TD>{entry.total > 0 ? `${pct}%` : "—"}</TD>
                    <TD>
                      <Badge
                        tone={
                          status === "Collegiate"
                            ? "success"
                            : status === "Non-collegiate"
                              ? "warning"
                              : status === "Discollegiate"
                                ? "danger"
                                : "neutral"
                        }
                      >
                        {status}
                      </Badge>
                    </TD>
                  </TR>
                );
              })
            )}
          </TBody>
        </Table>
      )}
    </div>
  );
}
