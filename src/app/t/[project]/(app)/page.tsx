import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Plus,
  Users,
  Wallet,
} from "lucide-react";
import { PageHeader, ProgressBar } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle, StatCard } from "@/components/ui/card";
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
import { getQuotaUsage } from "@/lib/quota";
import { formatCurrency, formatDate, money } from "@/lib/utils";
import { requireTenantSession } from "@/lib/auth/guards";
import { notFound } from "next/navigation";

export const metadata = { title: "Dashboard" };

export default async function TenantDashboardPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    students,
    teachers,
    classes,
    houses,
    presentToday,
    dues,
    recentStudents,
    upcomingExams,
    usage,
  ] = await Promise.all([
    prisma.student.count({
      where: { projectId: project.id, status: "ACTIVE", deletedAt: null },
    }),
    prisma.teacher.count({
      where: { projectId: project.id, status: true, deletedAt: null },
    }),
    prisma.class.count({
      where: { projectId: project.id, deletedAt: null },
    }),
    prisma.house.count({
      where: { projectId: project.id, deletedAt: null },
    }),
    prisma.attendance.count({
      where: {
        projectId: project.id,
        date: startOfToday,
        status: { in: ["PRESENT", "LATE"] },
      },
    }),
    prisma.studentFeeAccount.aggregate({
      where: { projectId: project.id, balance: { gt: 0 } },
      _sum: { balance: true },
      _count: true,
    }),
    prisma.student.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        class: { select: { name: true } },
        house: { select: { name: true } },
      },
    }),
    prisma.exam.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        startDate: { gte: startOfToday },
      },
      orderBy: { startDate: "asc" },
      take: 4,
      include: { class: { select: { name: true } } },
    }),
    getQuotaUsage(project.id),
  ]);

  const duesTotal = money(dues._sum.balance ?? 0);
  const studentPct =
    usage.studentQuota > 0
      ? Math.round((usage.students / usage.studentQuota) * 100)
      : 0;
  const teacherPct =
    usage.teacherQuota > 0
      ? Math.round((usage.teachers / usage.teacherQuota) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back to ${project.settings?.orgName ?? project.name}`}
        description="Snapshot of your institution for today."
        actions={
          <Link
            href="/students/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Add student
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active students"
          value={students}
          hint={`Quota ${usage.studentQuota} seats`}
          icon={<GraduationCap className="h-5 w-5" />}
        />
        <StatCard
          label="Teachers"
          value={teachers}
          hint={`Quota ${usage.teacherQuota} seats`}
          icon={<Users className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Present today"
          value={presentToday}
          hint={`Across ${classes} classes / ${houses} sections`}
          icon={<CalendarCheck className="h-5 w-5" />}
          tone="info"
        />
        <StatCard
          label="Outstanding fees"
          value={formatCurrency(duesTotal)}
          hint={`${dues._count} student account${dues._count === 1 ? "" : "s"} due`}
          icon={<Wallet className="h-5 w-5" />}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recently added students</CardTitle>
              <p className="text-sm text-muted-foreground">
                Latest profiles created in your project.
              </p>
            </div>
            <Link
              href="/students"
              className="text-sm font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <Table className="border-0">
              <THead>
                <TR>
                  <TH>Student</TH>
                  <TH>Code</TH>
                  <TH>Class</TH>
                  <TH>Section</TH>
                  <TH>Added</TH>
                </TR>
              </THead>
              <TBody>
                {recentStudents.length === 0 ? (
                  <EmptyRow colSpan={5} message="No students yet. Add your first student." />
                ) : (
                  recentStudents.map((student) => (
                    <TR key={student.id}>
                      <TD>
                        <Link
                          href={`/students/${student.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {student.name}
                        </Link>
                      </TD>
                      <TD className="text-muted-foreground">{student.code}</TD>
                      <TD>{student.class.name}</TD>
                      <TD>{student.house.name}</TD>
                      <TD className="text-muted-foreground">
                        {formatDate(student.createdAt)}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Seat usage</CardTitle>
              <p className="text-sm text-muted-foreground">
                Sold quotas from your subscription.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-medium">Students</p>
                <ProgressBar
                  value={usage.students}
                  max={usage.studentQuota}
                  tone={studentPct >= 95 ? "danger" : studentPct >= 80 ? "warning" : "ok"}
                />
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Teachers</p>
                <ProgressBar
                  value={usage.teachers}
                  max={usage.teacherQuota}
                  tone={teacherPct >= 95 ? "danger" : teacherPct >= 80 ? "warning" : "ok"}
                />
              </div>
              <Link
                href="/settings/billing"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Request a quota increase <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming exams</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {upcomingExams.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No scheduled exams.
                </p>
              ) : (
                upcomingExams.map((exam) => (
                  <div
                    key={exam.id}
                    className="flex items-center justify-between rounded-xl border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{exam.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {exam.class.name}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(exam.startDate)}
                    </p>
                  </div>
                ))
              )}
              <Link
                href="/exams"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                <ClipboardList className="h-4 w-4" /> Manage exams
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
