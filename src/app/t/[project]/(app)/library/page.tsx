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
import { deleteBook, saveBook } from "@/server/actions/library";

export const metadata = { title: "Library" };

export default async function LibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const slug = (await params).project;
  const { edit = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canAdd = await canUser(session, "Library", "add");
  const canEdit = await canUser(session, "Library", "edit");
  const canDelete = await canUser(session, "Library", "delete");

  const books = await prisma.book.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { title: "asc" },
  });
  const editing = edit ? books.find((book) => book.id === edit) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Library"
        description="Book catalogue and copy counts."
      />

      {canAdd || editing ? (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">
            {editing ? `Edit — ${editing.title}` : "Add a book"}
          </h2>
          <RecordForm
            action={saveBook}
            submitLabel={editing ? "Save changes" : "Add book"}
            cancelHref={editing ? "/library" : undefined}
            hidden={editing ? { id: editing.id } : undefined}
            fields={[
              {
                name: "title",
                label: "Title",
                required: true,
                defaultValue: editing?.title ?? "",
              },
              {
                name: "author",
                label: "Author",
                defaultValue: editing?.author ?? "",
              },
              {
                name: "isbn",
                label: "ISBN",
                defaultValue: editing?.isbn ?? "",
              },
              {
                name: "category",
                label: "Category",
                defaultValue: editing?.category ?? "",
              },
              {
                name: "totalCopies",
                label: "Total copies",
                type: "number",
                min: 0,
                required: true,
                defaultValue: editing?.totalCopies ?? 1,
              },
              {
                name: "shelf",
                label: "Shelf / location",
                defaultValue: editing?.shelf ?? "",
              },
            ]}
          />
        </Card>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Title</TH>
            <TH>Author</TH>
            <TH>Category</TH>
            <TH>ISBN</TH>
            <TH>Copies</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {books.length === 0 ? (
            <EmptyRow colSpan={7} message="No books in the catalogue yet." />
          ) : (
            books.map((book) => (
              <TR key={book.id}>
                <TD>
                  <p className="font-medium">{book.title}</p>
                  {book.shelf ? (
                    <p className="text-xs text-muted-foreground">{book.shelf}</p>
                  ) : null}
                </TD>
                <TD>{book.author ?? "—"}</TD>
                <TD>{book.category ?? "—"}</TD>
                <TD>{book.isbn ?? "—"}</TD>
                <TD>
                  <span
                    className={
                      book.availableCopies > 0 ? "text-emerald-700" : "text-rose-700"
                    }
                  >
                    {book.availableCopies}
                  </span>{" "}
                  / {book.totalCopies}
                </TD>
                <TD>{book.status ? "Active" : "Inactive"}</TD>
                <TD className="text-right">
                  {canEdit ? (
                    <a
                      href={`/library?edit=${book.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </a>
                  ) : null}
                  {canDelete ? (
                    <ConfirmForm
                      action={deleteBook}
                      hidden={{ id: book.id }}
                      confirmText={`Remove "${book.title}" from the catalogue?`}
                      variant="ghost"
                    >
                      Remove
                    </ConfirmForm>
                  ) : null}
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
