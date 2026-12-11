import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { PersonAttendanceForm } from "@/components/attendance/person-attendance-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveTeacherAttendance } from "@/server/actions/attendance";
import { calendarDate, calendarDateInput, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Teacher attendance" };

export default async function TeacherAttendancePage({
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
  const [teachers, existing] = await Promise.all([
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    }),
    prisma.teacherAttendance.findMany({
      where: { projectId: project.id, date: dateValue },
    }),
  ]);
  const statusMap = new Map(
    existing.map((record) => [record.teacherId, record.status]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher attendance"
        description="Mark daily attendance for teaching staff."
      />
      <AttendanceTabs active="/attendance/teachers" />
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
        action={saveTeacherAttendance}
        date={date}
        label="Teacher"
        people={teachers.map((teacher) => ({
          id: teacher.id,
          name: teacher.name,
          code: teacher.code,
          status: statusMap.get(teacher.id) ?? "PRESENT",
        }))}
      />
    </div>
  );
}
