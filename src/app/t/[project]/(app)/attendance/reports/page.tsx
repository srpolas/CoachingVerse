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
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export const metadata = { title: "Attendance reports" };

export default async function AttendanceReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; from?: string; to?: string }>;
}) {
  const slug = (await params).project;
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const {
    classId = "",
    from = firstOfMonth,
    to = now.toISOString().slice(0, 10),
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, settings] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
  ]);
  const selectedClass = classes.find((cls) => cls.id === classId);

  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T23:59:59`);

  const [students, records] = selectedClass
    ? await Promise.all([
        prisma.student.findMany({
          where: {
            projectId: project.id,
            classId: selectedClass.id,
            deletedAt: null,
          },
          include: { house: { select: { name: true } } },
          orderBy: { roll: "asc" },
        }),
        prisma.attendance.findMany({
          where: {
            projectId: project.id,
            classId: selectedClass.id,
            subjectId: null,
            date: { gte: fromDate, lte: toDate },
          },
          select: { studentId: true, status: true },
        }),
      ])
    : [[], []];

  const counts = new Map<
    string,
    { present: number; absent: number; late: number; leave: number; total: number }
  >();
  for (const record of records) {
    const entry = counts.get(record.studentId) ?? {
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      total: 0,
    };
    entry.total += 1;
    if (record.status === "PRESENT") entry.present += 1;
    else if (record.status === "ABSENT") entry.absent += 1;
    else if (record.status === "LATE") entry.late += 1;
    else if (record.status === "LEAVE") entry.leave += 1;
    counts.set(record.studentId, entry);
  }

  const collegiate = money(settings?.collegiatePct ?? 75);
  const nonCollegiate = money(settings?.nonCollegiatePct ?? 60);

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

      {selectedClass ? (
        <Table>
          <THead>
            <TR>
              <TH>Roll</TH>
              <TH>Student</TH>
              <TH>Section</TH>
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
            {students.length === 0 ? (
              <EmptyRow colSpan={10} message="No students in this class." />
            ) : (
              students.map((student) => {
                const entry = counts.get(student.id) ?? {
                  present: 0,
                  absent: 0,
                  late: 0,
                  leave: 0,
                  total: 0,
                };
                const pct =
                  entry.total > 0
                    ? Math.round(
                        ((entry.present + entry.late) / entry.total) * 10000,
                      ) / 100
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
                  <TR key={student.id}>
                    <TD>{student.roll}</TD>
                    <TD className="font-medium">{student.name}</TD>
                    <TD>{student.house.name}</TD>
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
      ) : (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Select a class to generate the attendance report.
        </p>
      )}
    </div>
  );
}
