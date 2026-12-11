import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { AdmissionTransferForm } from "@/components/admissions/admission-transfer-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Transfer admission students" };

export default async function AdmissionTransferPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [campaigns, classes] = await Promise.all([
    prisma.admissionCampaign.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: {
        id: true,
        name: true,
        houses: {
          where: { deletedAt: null },
          orderBy: { order: "asc" },
          select: { id: true, name: true },
        },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transfer admission students"
        description="Move the students enrolled through a campaign into another class or session."
      />
      <AdmissionTransferForm
        campaigns={campaigns.map((campaign) => ({
          id: campaign.id,
          name: campaign.name,
          className: campaign.class.name,
        }))}
        classes={classes}
      />
    </div>
  );
}
