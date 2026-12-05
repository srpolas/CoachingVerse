import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Admission" };
export const dynamic = "force-dynamic";

export default async function PublicAdmissionPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const campaigns = await prisma.admissionCampaign.findMany({
    where: { projectId: project.id, deletedAt: null, isPublished: true },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admission"
        description="Open admission campaigns. Apply online — no account needed."
      />
      {campaigns.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No admission campaigns are open right now.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {campaigns.map((campaign) => (
            <Card key={campaign.id} className="flex flex-col p-5">
              <h2 className="font-semibold">{campaign.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {campaign.class.name}
                {campaign.description ? ` · ${campaign.description}` : ""}
              </p>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Application fee</dt>
                  <dd className="font-medium">{money(Number(campaign.fee))}</dd>
                </div>
                {campaign.startDate ? (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Opens</dt>
                    <dd>{formatDate(campaign.startDate)}</dd>
                  </div>
                ) : null}
                {campaign.endDate ? (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Closes</dt>
                    <dd>{formatDate(campaign.endDate)}</dd>
                  </div>
                ) : null}
              </dl>
              <Link
                href={`/portal/admission/${campaign.id}`}
                className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Apply now
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
