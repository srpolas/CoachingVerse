import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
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
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalTeacher } from "@/lib/portal";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My class tests" };
export const dynamic = "force-dynamic";

export default async function PortalClassTestsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["TEACHER"]);

  const teacher = await loadPortalTeacher(session);
  const subjectIds = (teacher?.subjectTeachers ?? []).map((row) => row.subjectId);

  const tests = teacher && subjectIds.length
    ? await prisma.classTestExam.findMany({
        where: {
          projectId: project.id,
          deletedAt: null,
          subjectId: { in: subjectIds },
        },
        include: {
          subject: { select: { name: true } },
          class: { select: { name: true } },
        },
        orderBy: { testDate: "desc" },
        take: 100,
      })
    : [];

  const mine = teacher
    ? tests.filter(
        (test) =>
          test.teacherId === teacher.id ||
          (Array.isArray(test.teacherIds) &&
            (test.teacherIds as string[]).includes(teacher.id)) ||
          test.teacherId == null,
      )
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My class tests"
        description="Class tests for your subjects."
      />
      <Table>
        <THead>
          <TR>
            <TH>Test</TH>
            <TH>Subject</TH>
            <TH>Class</TH>
            <TH>Date</TH>
            <TH>Full mark</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {mine.length === 0 ? (
            <EmptyRow colSpan={6} message="No class tests for your subjects." />
          ) : (
            mine.map((test) => (
              <TR key={test.id}>
                <TD className="font-medium">{test.testName}</TD>
                <TD>{test.subject.name}</TD>
                <TD>{test.class.name}</TD>
                <TD>{test.testDate ? formatDate(test.testDate) : "—"}</TD>
                <TD>{Number(test.fullMark)}</TD>
                <TD className="text-right">
                  <Link
                    href={`/class-tests/${test.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Enter marks
                  </Link>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
