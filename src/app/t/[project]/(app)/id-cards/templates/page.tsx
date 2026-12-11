import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Badge } from "@/components/ui/card";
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
import {
  deleteCardTemplate,
  saveCardTemplate,
  setDefaultCardTemplate,
} from "@/server/actions/id-cards";
import { cloneCardTemplate } from "@/server/actions/id-cards";

export const metadata = { title: "ID card templates" };
export const dynamic = "force-dynamic";

export default async function IdCardTemplatesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canAdd = await canUser(session, "IdCards", "add");
  const canEdit = await canUser(session, "IdCards", "edit");
  const canDelete = await canUser(session, "IdCards", "delete");

  const templates = await prisma.idCardTemplate.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ targetType: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="ID card templates"
        description="Background, accent colour and photo settings for each card type."
      />

      {canAdd ? (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">New template</h2>
          <RecordForm
            action={saveCardTemplate}
            submitLabel="Create template"
            fields={[
              { name: "name", label: "Template name", required: true },
              {
                name: "targetType",
                label: "Card type",
                type: "select",
                defaultValue: "STUDENT",
                options: [
                  { value: "STUDENT", label: "Student" },
                  { value: "TEACHER", label: "Teacher" },
                  { value: "STAFF", label: "Staff" },
                ],
              },
              { name: "background", label: "Background image", type: "file", accept: "image/*" },
              {
                name: "accentColor",
                label: "Accent colour",
                placeholder: "#4f46e5",
              },
              {
                name: "showPhoto",
                label: "Show photo",
                type: "checkbox",
                defaultValue: true,
              },
              {
                name: "isDefault",
                label: "Use as default for this card type",
                type: "checkbox",
              },
            ]}
          />
        </div>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Name</TH>
            <TH>Type</TH>
            <TH>Default</TH>
            {canEdit || canDelete ? <TH /> : null}
          </TR>
        </THead>
        <TBody>
          {templates.length === 0 ? (
            <EmptyRow colSpan={canEdit || canDelete ? 4 : 3} message="No templates yet." />
          ) : (
            templates.map((template) => (
              <TR key={template.id}>
                <TD className="font-medium">{template.name}</TD>
                <TD>{template.targetType}</TD>
                <TD>
                  {template.isDefault ? (
                    <Badge tone="success">Default</Badge>
                  ) : (
                    <Badge tone="neutral">—</Badge>
                  )}
                </TD>
                {canEdit || canDelete ? (
                  <TD className="text-right">
                    <div className="flex justify-end gap-3">
                      {canEdit ? (
                        <ConfirmForm
                          action={cloneCardTemplate}
                          hidden={{ id: template.id, name: `${template.name} (copy)` }}
                          confirmText={`Copy "${template.name}" as "${template.name} (copy)"?`}
                          variant="ghost"
                        >
                          Copy
                        </ConfirmForm>
                      ) : null}
                      {canEdit && !template.isDefault ? (
                        <ConfirmForm
                          action={setDefaultCardTemplate}
                          hidden={{ id: template.id }}
                          confirmText={`Make "${template.name}" the default?`}
                          variant="ghost"
                        >
                          Make default
                        </ConfirmForm>
                      ) : null}
                      {canDelete ? (
                        <ConfirmForm
                          action={deleteCardTemplate}
                          hidden={{ id: template.id }}
                          confirmText={`Delete template "${template.name}"?`}
                          variant="ghost"
                        >
                          Delete
                        </ConfirmForm>
                      ) : null}
                    </div>
                  </TD>
                ) : null}
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
