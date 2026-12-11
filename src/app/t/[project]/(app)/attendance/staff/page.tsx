import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { PersonAttendanceForm } from "@/components/attendance/person-attendance-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveStaffAttendance } from "@/server/actions/attendance";
import { calendarDate, calendarDateInput, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Staff attendance" };

export default async function StaffAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const slug = (await params).project;
  const { date = calendarDateInput() } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const dateValue = parseCalendarDate(date) ?? calendarDate();
  const [staff, existing] = await Promise.all([
    prisma.staff.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.staffAttendance.findMany({
      where: { projectId: project.id, date: dateValue },
    }),
  ]);
  const statusMap = new Map(
    existing.map((record) => [record.staffId, record.status]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff attendance"
        description="Mark daily attendance for non-teaching staff."
      />
      <AttendanceTabs active="/attendance/staff" />
      <form method="get" className="flex items-end gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Date</label>
          <Input name="date" type="date" defaultValue={date} className="w-44" />
        </div>
        <Button type="submit" variant="outline">
          Load
        </Button>
      </form>
      <PersonAttendanceForm
        action={saveStaffAttendance}
        date={date}
        label="Staff"
        people={staff.map((member) => ({
          id: member.id,
          name: member.name,
          code: member.code,
          status: statusMap.get(member.id) ?? "PRESENT",
        }))}
      />
    </div>
  );
}
