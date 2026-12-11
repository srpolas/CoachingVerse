import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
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
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import {
  deleteClassTest,
  setClassTestStatus,
} from "@/server/actions/class-tests";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Class tests" };

export default async function ClassTestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string }>;
}) {
  const slug = (await params).project;
  const { classId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const [classes, tests, canEdit, canDelete] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.classTestExam.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      orderBy: [{ testDate: "desc" }, { createdAt: "desc" }],
      include: {
        class: { select: { name: true } },
        house: { select: { name: true } },
        subject: { select: { name: true } },
        mainExam: { select: { name: true } },
        _count: { select: { marks: true } },
      },
    }),
    canUser(session, "ClassTestExams", "edit"),
    canUser(session, "ClassTestExams", "delete"),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Class tests"
        description="Short subject tests; marked components can be fed by them."
        actions={
          <>
            <Link href="/class-tests/batch">
              <Button variant="outline">Create for several subjects</Button>
            </Link>
            <Link href="/class-tests/new">
              <Button>
                <Plus className="h-4 w-4" /> New class test
              </Button>
            </Link>
          </>
        }
      />

      <form method="get" className="flex flex-wrap items-center gap-2">
        <Select name="classId" defaultValue={classId} className="w-44">
          <option value="">All classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline" size="sm">
          Filter
        </Button>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Test</TH>
            <TH>Class</TH>
            <TH>Section</TH>
            <TH>Subject</TH>
            <TH>Main exam</TH>
            <TH>Date</TH>
            <TH>Full / pass</TH>
            <TH>Marks</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {tests.length === 0 ? (
            <EmptyRow colSpan={10} message="No class tests yet." />
          ) : (
            tests.map((test) => (
              <TR key={test.id}>
                <TD>
                  <Link
                    href={`/class-tests/${test.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {test.testName}
                  </Link>
                  {test.roomNo ? (
                    <p className="text-xs text-muted-foreground">
                      Room {test.roomNo}
                      {test.startTime
                        ? ` · ${test.startTime}${test.endTime ? `–${test.endTime}` : ""}`
                        : ""}
                    </p>
                  ) : null}
                </TD>
                <TD>{test.class.name}</TD>
                <TD>{test.house?.name ?? "All sections"}</TD>
                <TD>{test.subject.name}</TD>
                <TD>{test.mainExam?.name ?? "—"}</TD>
                <TD className="text-muted-foreground">
                  {test.testDate ? formatDate(test.testDate) : "—"}
                </TD>
                <TD>
                  {Number(test.fullMark)} / {Number(test.passMark)}
                </TD>
                <TD>{test._count.marks}</TD>
                <TD>
                  <Badge tone={test.status ? "success" : "neutral"}>
                    {test.status ? "Active" : "Disabled"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    <Link
                      href={`/class-tests/${test.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Enter marks
                    </Link>
                    {canEdit ? (
                      <>
                        <Link
                          href={`/class-tests/${test.id}/edit`}
                          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Link>
                        <ConfirmForm
                          action={setClassTestStatus}
                          hidden={{
                            id: test.id,
                            status: test.status ? "false" : "true",
                          }}
                          variant="ghost"
                        >
                          {test.status ? "Disable" : "Enable"}
                        </ConfirmForm>
                      </>
                    ) : null}
                    {canDelete ? (
                      <ConfirmForm
                        action={deleteClassTest}
                        hidden={{ id: test.id }}
                        confirmText={`Delete ${test.testName} and its marks?`}
                        variant="ghost"
                      >
                        Delete
                      </ConfirmForm>
                    ) : null}
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
