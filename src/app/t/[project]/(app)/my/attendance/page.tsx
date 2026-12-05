import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, StatCard } from "@/components/ui/card";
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
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent, loadPortalTeacher } from "@/lib/portal";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My attendance" };
export const dynamic = "force-dynamic";

type Row = { id: string; date: Date; status: string };

function AttendanceView({ rows }: { rows: Row[] }) {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.status] = (counts[row.status] ?? 0) + 1;
  const marked = rows.length;
  const presentPct =
    marked > 0 ? Math.round(((counts.PRESENT ?? 0) / marked) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Records" value={marked} tone="neutral" />
        <StatCard label="Present" value={counts.PRESENT ?? 0} tone="success" />
        <StatCard label="Absent" value={counts.ABSENT ?? 0} tone="danger" />
        <StatCard label="Late" value={counts.LATE ?? 0} tone="warning" />
        <StatCard label="Attendance" value={`${presentPct}%`} tone="info" />
      </div>
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Recent records</h2>
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={2} message="No attendance recorded yet." />
            ) : (
              rows.map((row) => (
                <TR key={row.id}>
                  <TD>{formatDate(row.date)}</TD>
                  <TD>{row.status}</TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}

export default async function PortalAttendancePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT", "TEACHER"]);

  if (session.role === "TEACHER") {
    const teacher = await loadPortalTeacher(session);
    const rows: Row[] = teacher
      ? await prisma.teacherAttendance.findMany({
          where: { projectId: project.id, teacherId: teacher.id },
          orderBy: { date: "desc" },
          take: 60,
        })
      : [];
    return (
      <>
        <PageHeader
          title="My attendance"
          description="Your day-by-day attendance record."
        />
        <AttendanceView rows={rows} />
      </>
    );
  }

  const student = await loadPortalStudent(session);
  const rows: Row[] = student
    ? await prisma.attendance.findMany({
        where: { projectId: project.id, studentId: student.id },
        orderBy: { date: "desc" },
        take: 60,
      })
    : [];
  return (
    <>
      <PageHeader
        title="My attendance"
        description="Your day-by-day attendance record."
      />
      <AttendanceView rows={rows} />
    </>
  );
}
