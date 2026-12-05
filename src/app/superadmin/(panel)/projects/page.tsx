import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Prisma, type ProjectStatus } from "@prisma/client";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/card";
import { ProjectStatusBadge } from "@/components/superadmin/badges";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requirePlatformAdmin();
  const { q = "", status = "" } = await searchParams;

  const where: Prisma.ProjectWhereInput = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
    ];
  }
  if (["ACTIVE", "TRIAL", "SUSPENDED", "ARCHIVED"].includes(status)) {
    where.status = status as ProjectStatus;
  }

  const projects = await prisma.project.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      subscriptions: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { package: true },
      },
    },
  });

  const ids = projects.map((p) => p.id);
  const [studentCounts, teacherCounts] = await Promise.all([
    prisma.student.groupBy({
      by: ["projectId"],
      where: { projectId: { in: ids }, status: "ACTIVE", deletedAt: null },
      _count: true,
    }),
    prisma.teacher.groupBy({
      by: ["projectId"],
      where: { projectId: { in: ids }, status: true, deletedAt: null },
      _count: true,
    }),
  ]);
  const studentMap = new Map(studentCounts.map((r) => [r.projectId, r._count]));
  const teacherMap = new Map(teacherCounts.map((r) => [r.projectId, r._count]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Every tenant on the platform. Sell packages by student and teacher seat counts."
        actions={
          <Link href="/superadmin/projects/new">
            <Button>
              <Plus className="h-4 w-4" /> New project
            </Button>
          </Link>
        }
      />

      <form className="flex flex-wrap items-center gap-2" method="get">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search by name or slug"
            className="pl-9"
          />
        </div>
        <Select name="status" defaultValue={status} className="w-40">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="TRIAL">Trial</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Project</TH>
            <TH>Status</TH>
            <TH>Package</TH>
            <TH>Seats used</TH>
            <TH>Quota</TH>
            <TH>Created</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {projects.length === 0 ? (
            <EmptyRow colSpan={7} message="No projects match this filter." />
          ) : (
            projects.map((project) => {
              const sub = project.subscriptions[0];
              const students = studentMap.get(project.id) ?? 0;
              const teachers = teacherMap.get(project.id) ?? 0;
              const studentPct = sub?.studentQuota
                ? Math.round((students / sub.studentQuota) * 100)
                : 0;
              return (
                <TR key={project.id}>
                  <TD>
                    <Link
                      href={`/superadmin/projects/${project.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {project.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{project.slug}</p>
                  </TD>
                  <TD>
                    <ProjectStatusBadge status={project.status} />
                  </TD>
                  <TD>{sub?.package.name ?? "—"}</TD>
                  <TD>
                    <div className="flex items-center gap-2 text-sm">
                      <span>
                        {students}/{sub?.studentQuota ?? 0} students
                      </span>
                      {studentPct >= 90 ? (
                        <Badge tone={studentPct >= 100 ? "danger" : "warning"}>
                          {studentPct}%
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {teachers}/{sub?.teacherQuota ?? 0} teachers
                    </p>
                  </TD>
                  <TD className="text-muted-foreground">
                    {sub ? `${sub.studentQuota} / ${sub.teacherQuota}` : "No active subscription"}
                  </TD>
                  <TD className="text-muted-foreground">
                    {formatDate(project.createdAt)}
                  </TD>
                  <TD className="text-right">
                    <Link
                      href={`/superadmin/projects/${project.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Open
                    </Link>
                  </TD>
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
