import { notFound } from "next/navigation";
import { PageHeader, ProgressBar } from "@/components/ui/layout";
import { StudentForm } from "@/components/people/student-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { getQuotaUsage } from "@/lib/quota";
import { saveStudent } from "@/server/actions/people";

export const metadata = { title: "Add student" };

export default async function NewStudentPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, usage] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      include: {
        houses: {
          where: { deletedAt: null },
          orderBy: { order: "asc" },
          select: { id: true, name: true, code: true },
        },
      },
    }),
    getQuotaUsage(project.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add student"
        description="Create a student profile. The quota is enforced before saving."
        actions={
          <div className="w-56">
            <ProgressBar
              value={usage.students}
              max={usage.studentQuota}
              tone={
                usage.students >= usage.studentQuota
                  ? "danger"
                  : usage.students / Math.max(1, usage.studentQuota) >= 0.8
                    ? "warning"
                    : "ok"
              }
            />
          </div>
        }
      />
      {usage.students >= usage.studentQuota ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          The student quota is full ({usage.students}/{usage.studentQuota}). Ask
          the SuperAdmin to increase it before adding new students.
        </div>
      ) : null}
      {classes.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Create a class and section first.
        </p>
      ) : (
        <StudentForm
          action={saveStudent}
          submitLabel="Create student"
          classes={classes.map((cls) => ({
            id: cls.id,
            name: cls.name,
            houses: cls.houses,
          }))}
        />
      )}
    </div>
  );
}
