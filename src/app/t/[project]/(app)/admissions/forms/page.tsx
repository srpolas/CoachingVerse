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
import { fieldsToRaw, readFormConfig } from "@/lib/admissions";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import {
  deleteAdmissionForm,
  saveAdmissionForm,
} from "@/server/actions/admissions";
import { cloneAdmissionForm } from "@/server/actions/admissions-bulk";

export const metadata = { title: "Application forms" };
export const dynamic = "force-dynamic";

export default async function AdmissionFormsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ edit?: string; clone?: string }>;
}) {
  const slug = (await params).project;
  const { edit = "", clone = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canAdd = await canUser(session, "Admissions", "add");
  const canEdit = await canUser(session, "Admissions", "edit");
  const canDelete = await canUser(session, "Admissions", "delete");

  const forms = await prisma.admissionForm.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { name: "asc" },
  });
  const editing = forms.find((form) => form.id === edit);
  const cloning = forms.find((form) => form.id === clone);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Application forms"
        description="Extra questions asked on top of name, mobile and guardian mobile."
      />

      {cloning ? (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">Copy “{cloning.name}”</h2>
          <RecordForm
            action={cloneAdmissionForm}
            submitLabel="Create the copy"
            cancelHref="/admissions/forms"
            hidden={{ id: cloning.id }}
            fields={[
              {
                name: "name",
                label: "Name of the copy",
                required: true,
                defaultValue: `${cloning.name} (copy)`,
              },
            ]}
          />
        </div>
      ) : null}

      {canAdd || editing ? (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">
            {editing ? `Edit — ${editing.name}` : "New form"}
          </h2>
          <RecordForm
            action={saveAdmissionForm}
            submitLabel={editing ? "Save changes" : "Create form"}
            cancelHref={editing ? "/admissions/forms" : undefined}
            hidden={editing ? { id: editing.id } : undefined}
            fields={[
              { name: "name", label: "Form name", required: true, defaultValue: editing?.name ?? "" },
              {
                name: "fields",
                label: "Fields (one per line: Label|type|required)",
                type: "textarea",
                required: true,
                fullWidth: true,
                defaultValue: editing ? fieldsToRaw(editing.config) : "",
                hint: "Example: Previous School|text|optional  ·  Guardian NID|text|required",
              },
            ]}
          />
        </div>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Form</TH>
            <TH>Fields</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {forms.length === 0 ? (
            <EmptyRow colSpan={3} message="No application forms yet." />
          ) : (
            forms.map((form) => {
              const fields = readFormConfig(form.config);
              return (
                <TR key={form.id}>
                  <TD className="font-medium">{form.name}</TD>
                  <TD>
                    <div className="flex flex-wrap gap-1">
                      {fields.map((field) => (
                        <Badge key={field.key} tone={field.required ? "warning" : "outline"}>
                          {field.label}
                        </Badge>
                      ))}
                    </div>
                  </TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-3">
                      {canEdit ? (
                        <>
                          <a
                            href={`/admissions/forms?edit=${form.id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            Edit
                          </a>
                          <a
                            href={`/admissions/forms?clone=${form.id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            Copy
                          </a>
                        </>
                      ) : null}
                      {canDelete ? (
                        <ConfirmForm
                          action={deleteAdmissionForm}
                          hidden={{ id: form.id }}
                          confirmText={`Delete form "${form.name}"?`}
                          variant="ghost"
                        >
                          Delete
                        </ConfirmForm>
                      ) : null}
                    </div>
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
