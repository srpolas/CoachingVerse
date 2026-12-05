import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Prisma, type StudentStatus } from "@prisma/client";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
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
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { getQuotaUsage } from "@/lib/quota";
import { deleteStudent } from "@/server/actions/people";

export const metadata = { title: "Students" };

export default async function StudentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ q?: string; classId?: string; status?: string }>;
}) {
  const slug = (await params).project;
  const { q = "", classId = "", status = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const where: Prisma.StudentWhereInput = {
    projectId: project.id,
    deletedAt: null,
  };
  if (classId) where.classId = classId;
  if (["ACTIVE", "INACTIVE", "TC"].includes(status)) {
    where.status = status as StudentStatus;
  }
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
      { guardianMobile: { contains: q } },
    ];
  }

  const [students, classes, usage] = await Promise.all([
    prisma.student.findMany({
      where,
      include: {
        class: { select: { name: true } },
        house: { select: { name: true } },
      },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
      take: 200,
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    getQuotaUsage(project.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description={`${usage.students} active of ${usage.studentQuota} sold seats.`}
        actions={
          <Link href="/students/new">
            <Button>
              <Plus className="h-4 w-4" /> Add student
            </Button>
          </Link>
        }
      />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Name, code or guardian mobile" className="pl-9" />
        </div>
        <Select name="classId" defaultValue={classId} className="w-40">
          <option value="">All classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </Select>
        <Select name="status" defaultValue={status} className="w-36">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="TC">TC</option>
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Student</TH>
            <TH>Code</TH>
            <TH>Roll</TH>
            <TH>Class</TH>
            <TH>Section</TH>
            <TH>Group</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {students.length === 0 ? (
            <EmptyRow colSpan={8} message="No students match this filter." />
          ) : (
            students.map((student) => (
              <TR key={student.id}>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-semibold">
                      {student.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={student.photoUrl}
                          alt=""
                          className="h-8 w-8 object-cover"
                        />
                      ) : (
                        student.name.slice(0, 1)
                      )}
                    </span>
                    <Link
                      href={`/students/${student.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {student.name}
                    </Link>
                  </div>
                </TD>
                <TD className="text-muted-foreground">{student.code}</TD>
                <TD>{student.roll}</TD>
                <TD>{student.class.name}</TD>
                <TD>{student.house.name}</TD>
                <TD>{student.group.replace("_", " ")}</TD>
                <TD>
                  <Badge
                    tone={
                      student.status === "ACTIVE"
                        ? "success"
                        : student.status === "INACTIVE"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {student.status}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/students/${student.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteStudent}
                      hidden={{ id: student.id }}
                      confirmText={`Delete ${student.name}? The profile is soft-deleted and can be restored by support.`}
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
      {students.length >= 200 ? (
        <p className="text-xs text-muted-foreground">
          Showing the first 200 students. Narrow the filters to see others.
        </p>
      ) : null}
    </div>
  );
}
