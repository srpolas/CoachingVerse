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
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { deleteTemplate, saveTemplate } from "@/server/actions/messaging";

export const metadata = { title: "Message templates" };
export const dynamic = "force-dynamic";

export default async function TemplatesPage({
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
  const canAdd = await canUser(session, "Messaging", "add");
  const canEdit = await canUser(session, "Messaging", "edit");
  const canDelete = await canUser(session, "Messaging", "delete");

  const templates = await prisma.messageTemplate.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { name: "asc" },
  });
  const editing = templates.find((row) => row.id === edit);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Message templates"
        description="Reusable messages with merge tags such as {StudentName} and {Date}."
      />

      {canAdd || editing ? (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">
            {editing ? `Edit — ${editing.name}` : "New template"}
          </h2>
          <RecordForm
            action={saveTemplate}
            submitLabel={editing ? "Save changes" : "Create template"}
            cancelHref={editing ? "/messaging/templates" : undefined}
            hidden={editing ? { id: editing.id } : undefined}
            fields={[
              {
                name: "name",
                label: "Name",
                required: true,
                defaultValue: editing?.name ?? "",
              },
              {
                name: "channel",
                label: "Channel",
                type: "select",
                defaultValue: editing?.channel ?? "SMS",
                options: [
                  { value: "SMS", label: "SMS" },
                  { value: "WHATSAPP", label: "WhatsApp" },
                ],
              },
              {
                name: "body",
                label: "Message",
                type: "textarea",
                required: true,
                fullWidth: true,
                defaultValue: editing?.body ?? "",
              },
            ]}
          />
        </div>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Name</TH>
            <TH>Channel</TH>
            <TH>Message</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {templates.length === 0 ? (
            <EmptyRow colSpan={4} message="No templates yet." />
          ) : (
            templates.map((template) => (
              <TR key={template.id}>
                <TD className="font-medium">{template.name}</TD>
                <TD>{template.channel}</TD>
                <TD className="max-w-md whitespace-normal text-xs">
                  {template.body}
                </TD>
                <TD className="text-right">
                  {canEdit ? (
                    <a
                      href={`/messaging/templates?edit=${template.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </a>
                  ) : null}
                  {canDelete ? (
                    <ConfirmForm
                      action={deleteTemplate}
                      hidden={{ id: template.id }}
                      confirmText={`Delete template "${template.name}"?`}
                      variant="ghost"
                    >
                      Delete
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
