import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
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
import { deleteClassTest } from "@/server/actions/exams";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Class tests" };

export default async function ClassTestsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const tests = await prisma.classTestExam.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      class: { select: { name: true } },
      subject: { select: { name: true } },
      mainExam: { select: { name: true } },
      _count: { select: { marks: true } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Class tests"
        description="Short subject tests; CQ/CT components can feed main-exam marks."
        actions={
          <Link href="/class-tests/new">
            <Button>
              <Plus className="h-4 w-4" /> New class test
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Test</TH>
            <TH>Class</TH>
            <TH>Subject</TH>
            <TH>Main exam</TH>
            <TH>Date</TH>
            <TH>Full / pass</TH>
            <TH>Marks</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {tests.length === 0 ? (
            <EmptyRow colSpan={8} message="No class tests yet." />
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
                </TD>
                <TD>{test.class.name}</TD>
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
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/class-tests/${test.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Enter marks
                    </Link>
                    <ConfirmForm
                      action={deleteClassTest}
                      hidden={{ id: test.id }}
                      confirmText={`Delete ${test.testName} and its marks?`}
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
    </div>
  );
}
