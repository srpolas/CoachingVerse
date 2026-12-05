import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { readFormConfig } from "@/lib/admissions";
import { getProjectBySlug } from "@/lib/tenant";
import { submitApplication } from "@/server/actions/admissions";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Apply for admission" };
export const dynamic = "force-dynamic";

export default async function PublicApplyPage({
  params,
}: {
  params: Promise<{ project: string; campaignId: string }>;
}) {
  const { project: slug, campaignId } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const campaign = await prisma.admissionCampaign.findFirst({
    where: {
      id: campaignId,
      projectId: project.id,
      deletedAt: null,
      isPublished: true,
    },
    include: {
      class: { select: { name: true } },
      form: { select: { config: true } },
    },
  });
  if (!campaign) notFound();

  const fields = readFormConfig(campaign.form?.config);
  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <PageHeader
        title={campaign.name}
        description={`${orgName} · ${campaign.class.name} · fee ${money(Number(campaign.fee))}`}
      />
      {campaign.endDate ? (
        <p className="text-sm text-muted-foreground">
          Applications close on {formatDate(campaign.endDate)}.
        </p>
      ) : null}

      <div className="rounded-2xl border border-border bg-card p-5">
        <RecordForm
          action={submitApplication}
          submitLabel="Submit application"
          hidden={{ projectId: project.id, campaignId: campaign.id }}
          fields={[
            { name: "name", label: "Full name", required: true },
            { name: "mobile", label: "Mobile number", required: true },
            { name: "guardianMobile", label: "Guardian mobile" },
            { name: "email", label: "Email", type: "email" },
            { name: "photo", label: "Photo", type: "file", accept: "image/*" },
            ...fields.map((field) => ({
              name: `field_${field.key}`,
              label: field.label,
              required: field.required,
              fullWidth: field.type === "textarea",
              type: field.type === "textarea" ? ("textarea" as const) : ("text" as const),
            })),
          ]}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        <Link className="hover:underline" href="/portal/admission">
          ← Back to campaigns
        </Link>
      </p>
    </div>
  );
}
