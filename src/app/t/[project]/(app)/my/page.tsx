import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Card, StatCard } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent, loadPortalTeacher } from "@/lib/portal";
import { money } from "@/lib/utils";

export const metadata = { title: "My dashboard" };
export const dynamic = "force-dynamic";

function startOfMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export default async function PortalHomePage({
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
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todays = teacher
      ? await prisma.teacherAttendance.findFirst({
          where: {
            projectId: project.id,
            teacherId: teacher.id,
            date: today,
          },
          select: { status: true },
        })
      : null;

    const subjects = teacher?.subjectTeachers ?? [];
    const classIds = [...new Set(subjects.map((row) => row.subject.classId))];

    return (
      <div className="space-y-6">
        <PageHeader
          title={`Welcome, ${session.name.split(" ")[0]}`}
          description={
            teacher
              ? `${subjects.length} subject(s) across ${classIds.length} class(es)`
              : "No teacher profile is linked to this account."
          }
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Subjects" value={subjects.length} tone="info" />
          <StatCard label="Classes" value={classIds.length} tone="neutral" />
          <StatCard
            label="Today's attendance"
            value={todays?.status ?? "Not marked"}
            tone={todays?.status === "PRESENT" ? "success" : "neutral"}
          />
        </div>

        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">My subjects</h2>
          {subjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No subjects assigned yet.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {subjects.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3">
                  <span>
                    <span className="font-medium">{row.subject.name}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {row.subject.class.name}
                    </span>
                  </span>
                  <Link
                    href={`/marks?subjectId=${row.subjectId}`}
                    className="text-primary hover:underline"
                  >
                    Enter marks
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  const student = await loadPortalStudent(session);
  if (!student) {
    return (
      <div className="space-y-4">
        <PageHeader title="My dashboard" />
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No student profile is linked to this account. Please contact the office.
        </Card>
      </div>
    );
  }

  const [attendance, account, publishedExams, issuedBooks] = await Promise.all([
    prisma.attendance.groupBy({
      by: ["status"],
      where: {
        projectId: project.id,
        studentId: student.id,
        date: { gte: startOfMonth() },
      },
      _count: { _all: true },
    }),
    prisma.studentFeeAccount.findFirst({
      where: { projectId: project.id, studentId: student.id },
      select: { balance: true, status: true },
    }),
    prisma.exam.count({
      where: {
        projectId: project.id,
        classId: student.classId,
        deletedAt: null,
        OR: [{ mainResultPublished: true }, { classTestResultPublished: true }],
      },
    }),
    prisma.bookIssue.count({
      where: {
        projectId: project.id,
        studentId: student.id,
        status: "ISSUED",
      },
    }),
  ]);

  const counts: Record<string, number> = {};
  for (const row of attendance) counts[row.status] = row._count._all;
  const marked = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const presentPct =
    marked > 0 ? Math.round(((counts.PRESENT ?? 0) / marked) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${student.name.split(" ")[0]}`}
        description={`${student.class.name} · ${student.house?.name ?? "—"} · Roll ${student.roll}`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Attendance this month" value={`${presentPct}%`} tone="success" />
        <StatCard
          label="Outstanding fees"
          value={money(Number(account?.balance ?? 0))}
          tone={Number(account?.balance ?? 0) > 0 ? "warning" : "neutral"}
        />
        <StatCard label="Published results" value={publishedExams} tone="info" />
        <StatCard label="Books issued" value={issuedBooks} tone="neutral" />
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">This month's attendance</h2>
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {["PRESENT", "ABSENT", "LATE", "LEAVE"].map((status) => (
            <div key={status} className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">{status}</p>
              <p className="text-lg font-semibold">{counts[status] ?? 0}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link className="text-primary hover:underline" href="/my/results">
            View results
          </Link>
          <Link className="text-primary hover:underline" href="/my/admit-card">
            Admit card
          </Link>
          <Link className="text-primary hover:underline" href="/my/leaves">
            Apply for leave
          </Link>
          <Link className="text-primary hover:underline" href="/my/library">
            My books
          </Link>
        </div>
      </Card>
    </div>
  );
}
