import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { notFound } from "next/navigation";
import { calendarDate } from "@/lib/utils";

export const metadata = { title: "Attendance" };

export default async function AttendanceHomePage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const today = calendarDate();
  const [studentStatuses, teacherStatuses, staffStatuses, classes] =
    await Promise.all([
      prisma.attendance.groupBy({
        by: ["status"],
        where: {
          projectId: project.id,
          date: today,
          ...(classScope ? { classId: { in: classScope } } : {}),
        },
        _count: true,
      }),
      prisma.teacherAttendance.groupBy({
        by: ["status"],
        where: { projectId: project.id, date: today },
        _count: true,
      }),
      prisma.staffAttendance.groupBy({
        by: ["status"],
        where: { projectId: project.id, date: today },
        _count: true,
      }),
      prisma.class.findMany({
        where: {
          projectId: project.id,
          deletedAt: null,
          ...(classScope ? { id: { in: classScope } } : {}),
        },
        orderBy: { numericalOrder: "asc" },
      }),
    ]);

  const count = (rows: typeof studentStatuses, status: string) =>
    rows.find((row) => row.status === status)?._count ?? 0;

  const links = [
    {
      href: "/attendance/digital",
      title: "Digital attendance",
      body: "Class-wise one-tap present/absent marking.",
    },
    {
      href: "/attendance/teachers",
      title: "Teacher attendance",
      body: "Daily attendance for teaching staff.",
    },
    {
      href: "/attendance/staff",
      title: "Staff attendance",
      body: "Daily attendance for non-teaching staff.",
    },
    {
      href: "/attendance/reports",
      title: "Reports",
      body: "Class attendance percentages and collegiate status.",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description="Daily marking, monthly percentages and collegiate classification."
      />
      <AttendanceTabs active="/attendance" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Students present today</p>
          <p className="mt-1 text-2xl font-semibold">
            {count(studentStatuses, "PRESENT") + count(studentStatuses, "LATE")}
          </p>
          <p className="text-xs text-muted-foreground">
            {count(studentStatuses, "ABSENT")} absent ·{" "}
            {count(studentStatuses, "LEAVE")} leave
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Teachers present today</p>
          <p className="mt-1 text-2xl font-semibold">
            {count(teacherStatuses, "PRESENT") + count(teacherStatuses, "LATE")}
          </p>
          <p className="text-xs text-muted-foreground">
            {count(teacherStatuses, "ABSENT")} absent
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Staff present today</p>
          <p className="mt-1 text-2xl font-semibold">
            {count(staffStatuses, "PRESENT") + count(staffStatuses, "LATE")}
          </p>
          <p className="text-xs text-muted-foreground">
            {count(staffStatuses, "ABSENT")} absent
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Classes</p>
          <p className="mt-1 text-2xl font-semibold">{classes.length}</p>
          <p className="text-xs text-muted-foreground">
            {new Date().toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="h-full p-5 transition-colors hover:bg-muted/40">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                  <CalendarCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold">{link.title}</p>
                  <p className="text-sm text-muted-foreground">{link.body}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
