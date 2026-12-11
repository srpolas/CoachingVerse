import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { NewEnrolForm } from "@/components/admissions/new-enrol-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export const metadata = { title: "New enrolment" };

export default async function NewEnrolPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ campaignId?: string }>;
}) {
  const { project: slug } = await params;
  const { campaignId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const campaigns = await prisma.admissionCampaign.findMany({
    where: { projectId: project.id, deletedAt: null },
    include: {
      class: {
        select: {
          name: true,
          houses: { where: { deletedAt: null }, orderBy: { order: "asc" }, select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="New enrolment"
        description="Enrol a student who walks in: the student record, the fee account and the portal login are created together."
      />
      <NewEnrolForm
        initialCampaignId={campaignId}
        campaigns={campaigns.map((campaign) => ({
          id: campaign.id,
          name: campaign.name,
          className: campaign.class.name,
          fee: String(money(campaign.fee)),
          houses: campaign.class.houses,
        }))}
      />
    </div>
  );
}
