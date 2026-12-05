import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { issueBook, returnBook } from "@/server/actions/library";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Issue / return" };

export default async function LibraryIssuesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canAdd = await canUser(session, "Library", "add");
  const canEdit = await canUser(session, "Library", "edit");

  const [books, students, teachers, issues] = await Promise.all([
    prisma.book.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        status: true,
        availableCopies: { gt: 0 },
      },
      orderBy: { title: "asc" },
    }),
    prisma.student.findMany({
      where: { projectId: project.id, status: "ACTIVE", deletedAt: null },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
    prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
    prisma.bookIssue.findMany({
      where: { projectId: project.id },
      include: {
        book: { select: { title: true } },
        student: { select: { name: true, code: true } },
        teacher: { select: { name: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 300,
    }),
  ]);

  const borrowerOptions = [
    ...students.map((student) => ({
      value: `STUDENT:${student.id}`,
      label: `Student — ${student.name} (${student.code})`,
    })),
    ...teachers.map((teacher) => ({
      value: `TEACHER:${teacher.id}`,
      label: `Teacher — ${teacher.name}`,
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Issue / return"
        description="Lend books to students and teachers, then record returns."
      />

      {canAdd ? (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Issue a book</h2>
          <RecordForm
            action={issueBook}
            submitLabel="Issue book"
            fields={[
              {
                name: "bookId",
                label: "Book",
                type: "select",
                required: true,
                options: [
                  { value: "", label: "Select a book" },
                  ...books.map((book) => ({
                    value: book.id,
                    label: `${book.title} — ${book.availableCopies} available`,
                  })),
                ],
              },
              {
                name: "borrower",
                label: "Borrower",
                type: "select",
                required: true,
                options: [
                  { value: "", label: "Select a borrower" },
                  ...borrowerOptions,
                ],
              },
              { name: "dueDate", label: "Due date", type: "date", required: true },
            ]}
          />
        </Card>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Book</TH>
            <TH>Borrower</TH>
            <TH>Issued</TH>
            <TH>Due</TH>
            <TH>Returned</TH>
            <TH>Status</TH>
            {canEdit ? <TH /> : null}
          </TR>
        </THead>
        <TBody>
          {issues.length === 0 ? (
            <EmptyRow
              colSpan={canEdit ? 7 : 6}
              message="No books have been issued yet."
            />
          ) : (
            issues.map((issue) => {
              const overdue =
                issue.status === "ISSUED" &&
                issue.dueDate &&
                issue.dueDate.getTime() < Date.now();
              return (
                <TR key={issue.id}>
                  <TD className="font-medium">{issue.book.title}</TD>
                  <TD>
                    {issue.student
                      ? `${issue.student.name} (${issue.student.code})`
                      : (issue.teacher?.name ?? "—")}
                  </TD>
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
                  {canEdit ? (
                    <TD className="text-right">
                      {issue.status === "ISSUED" ? (
                        <ConfirmForm
                          action={returnBook}
                          hidden={{ id: issue.id }}
                          confirmText="Mark this book as returned?"
                          variant="outline"
                        >
                          Return
                        </ConfirmForm>
                      ) : null}
                    </TD>
                  ) : null}
                </TR>
              );
            })
          )}
        </TBody>
      </Table>
    </div>
  );
}
