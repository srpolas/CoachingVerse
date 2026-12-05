import { notFound } from "next/navigation";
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
import { loadPortalStudent, loadPortalTeacher } from "@/lib/portal";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My library" };
export const dynamic = "force-dynamic";

export default async function PortalLibraryPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT", "TEACHER"]);

  let studentId: string | null = null;
  let teacherId: string | null = null;

  if (session.role === "TEACHER") {
    const teacher = await loadPortalTeacher(session);
    teacherId = teacher?.id ?? null;
  } else {
    const student = await loadPortalStudent(session);
    studentId = student?.id ?? null;
  }

  const issues = await prisma.bookIssue.findMany({
    where: {
      projectId: project.id,
      ...(studentId ? { studentId } : {}),
      ...(teacherId ? { teacherId } : {}),
    },
    include: { book: { select: { title: true } } },
    orderBy: { issuedAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My library"
        description="Books issued to you and their return status."
      />
      <Table>
        <THead>
          <TR>
            <TH>Book</TH>
            <TH>Issued</TH>
            <TH>Due</TH>
            <TH>Returned</TH>
            <TH>Status</TH>
          </TR>
        </THead>
        <TBody>
          {issues.length === 0 ? (
            <EmptyRow colSpan={5} message="No books issued to you." />
          ) : (
            issues.map((issue) => {
              const overdue =
                issue.status === "ISSUED" &&
                issue.dueDate &&
                issue.dueDate.getTime() < Date.now();
              return (
                <TR key={issue.id}>
                  <TD className="font-medium">{issue.book.title}</TD>
                  <TD>{formatDate(issue.issuedAt)}</TD>
                  <TD>
                    {issue.dueDate ? formatDate(issue.dueDate) : "—"}
                    {overdue ? (
                      <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">
                        Overdue
                      </span>
                    ) : null}
                  </TD>
                  <TD>
                    {issue.returnedAt ? formatDate(issue.returnedAt) : "—"}
                  </TD>
                  <TD>{issue.status}</TD>
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
