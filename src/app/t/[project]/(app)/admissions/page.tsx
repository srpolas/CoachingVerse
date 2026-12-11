import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Badge, Card } from "@/components/ui/card";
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
  deleteCampaign,
  saveCampaign,
  toggleCampaignPublish,
} from "@/server/actions/admissions";
import { cloneCampaign } from "@/server/actions/admissions-bulk";
import { formatDate, money } from "@/lib/utils";
import { toDateInputValue } from "@/lib/utils";

export const metadata = { title: "Admissions" };
export const dynamic = "force-dynamic";

export default async function AdmissionsPage({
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

  const [classes, forms, campaigns] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.admissionForm.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
    }),
    prisma.admissionCampaign.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: {
        class: { select: { name: true } },
        form: { select: { name: true } },
        _count: { select: { applicants: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const editing = campaigns.find((row) => row.id === edit);
  const cloning = campaigns.find((row) => row.id === clone);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admissions"
        description="Campaigns, applications and enrolment."
        actions={
          <>
            <Link href="/admissions/new-enrol">
              <Card className="px-3 py-1.5 text-sm hover:bg-muted">New enrolment</Card>
            </Link>
            <Link href="/admissions/transfer">
              <Card className="px-3 py-1.5 text-sm hover:bg-muted">Transfer students</Card>
            </Link>
            <Link href="/admissions/reports">
              <Card className="px-3 py-1.5 text-sm hover:bg-muted">Reports</Card>
            </Link>
            <Link href="/admissions/forms">
              <Card className="px-3 py-1.5 text-sm hover:bg-muted">Application forms</Card>
            </Link>
          </>
        }
      />

      {cloning ? (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Copy “{cloning.name}”</h2>
          <RecordForm
            action={cloneCampaign}
            submitLabel="Create the copy"
            cancelHref="/admissions"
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
        </Card>
      ) : null}

      {canAdd || editing ? (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">
            {editing ? `Edit — ${editing.name}` : "New campaign"}
          </h2>
          <RecordForm
            action={saveCampaign}
            submitLabel={editing ? "Save changes" : "Create campaign"}
            cancelHref={editing ? "/admissions" : undefined}
            hidden={editing ? { id: editing.id } : undefined}
            fields={[
              { name: "name", label: "Campaign name", required: true, defaultValue: editing?.name ?? "" },
              {
                name: "classId",
                label: "Class",
                type: "select",
                required: true,
                defaultValue: editing?.classId ?? "",
                options: [
                  { value: "", label: "Select class" },
                  ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
                ],
              },
              {
                name: "fee",
                label: "Application fee",
                type: "number",
                min: 0,
                step: "0.01",
                defaultValue: editing ? Number(editing.fee) : 0,
              },
              {
                name: "formId",
                label: "Application form",
                type: "select",
                defaultValue: editing?.formId ?? "",
                options: [
                  { value: "", label: "Basic form only" },
                  ...forms.map((form) => ({ value: form.id, label: form.name })),
                ],
              },
              {
                name: "startDate",
                label: "Opens",
                type: "date",
                defaultValue: editing?.startDate ? toDateInputValue(editing.startDate) : "",
              },
              {
                name: "endDate",
                label: "Closes",
                type: "date",
                defaultValue: editing?.endDate ? toDateInputValue(editing.endDate) : "",
              },
              {
                name: "isPublished",
                label: "Publish on the public portal",
                type: "checkbox",
                defaultValue: editing?.isPublished ?? false,
              },
              {
                name: "requiresValidation",
                label: "Check the class roll on every application",
                type: "checkbox",
                defaultValue: editing?.requiresValidation ?? false,
              },
              {
                name: "description",
                label: "Description",
                type: "textarea",
                fullWidth: true,
                defaultValue: editing?.description ?? "",
              },
            ]}
          />
        </Card>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Campaign</TH>
            <TH>Class</TH>
            <TH>Fee</TH>
            <TH>Window</TH>
            <TH>Form</TH>
            <TH>Applicants</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {campaigns.length === 0 ? (
            <EmptyRow colSpan={8} message="No admission campaigns yet." />
          ) : (
            campaigns.map((campaign) => (
              <TR key={campaign.id}>
                <TD>
                  <Link
                    href={`/admissions/${campaign.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {campaign.name}
                  </Link>
                </TD>
                <TD>{campaign.class.name}</TD>
                <TD>{money(Number(campaign.fee))}</TD>
                <TD className="text-xs">
                  {campaign.startDate ? formatDate(campaign.startDate) : "—"} →{" "}
                  {campaign.endDate ? formatDate(campaign.endDate) : "—"}
                </TD>
                <TD>{campaign.form?.name ?? "Basic"}</TD>
                <TD>{campaign._count.applicants}</TD>
                <TD>
                  <Badge tone={campaign.isPublished ? "success" : "neutral"}>
                    {campaign.isPublished ? "Published" : "Draft"}
                  </Badge>
                </TD>
                <TD className="text-right">
                  <div className="flex justify-end gap-3">
                    {canEdit ? (
                      <>
                        <Link
                          href={`/admissions?edit=${campaign.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Edit
                        </Link>
                        <Link
                          href={`/admissions?clone=${campaign.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Copy
                        </Link>
                        <ConfirmForm
                          action={toggleCampaignPublish}
                          hidden={{ id: campaign.id }}
                          confirmText={
                            campaign.isPublished
                              ? "Hide this campaign from applicants?"
                              : "Publish this campaign on the public portal?"
                          }
                          variant="ghost"
                        >
                          {campaign.isPublished ? "Unpublish" : "Publish"}
                        </ConfirmForm>
                      </>
                    ) : null}
                    {canDelete ? (
                      <ConfirmForm
                        action={deleteCampaign}
                        hidden={{ id: campaign.id }}
                        confirmText={`Delete campaign "${campaign.name}"?`}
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
