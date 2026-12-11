import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatCurrency, money } from "@/lib/utils";

export const metadata = { title: "Admission reports" };

export default async function AdmissionReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ campaignId?: string; classId?: string }>;
}) {
  const { project: slug } = await params;
  const { campaignId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const campaigns = await prisma.admissionCampaign.findMany({
    where: { projectId: project.id, deletedAt: null },
    include: { class: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const applicants = await prisma.admissionApplicant.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      ...(campaignId ? { campaignId } : {}),
    },
    select: {
      id: true,
      campaignId: true,
      status: true,
      amountPaid: true,
      isLocked: true,
      createdAt: true,
      form: true,
    },
  });

  const byStatus = applicants.reduce(
    (acc, row) => {
      acc[row.status] = (acc[row.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const collected = applicants.reduce((sum, row) => sum + money(row.amountPaid), 0);
  const locked = applicants.filter((row) => row.isLocked).length;

  // Applicants by the group their form asked for, where the form has one.
  const byGroup = new Map<string, number>();
  for (const applicant of applicants) {
    const answers =
      applicant.form && typeof applicant.form === "object" && "answers" in applicant.form
        ? ((applicant.form as { answers?: Record<string, string> }).answers ?? {})
        : {};
    const group = answers.group?.trim();
    if (group) byGroup.set(group, (byGroup.get(group) ?? 0) + 1);
  }

  const perCampaign = campaigns.map((campaign) => {
    const rows = applicants.filter((row) => row.campaignId === campaign.id);
    return {
      campaign,
      total: rows.length,
      pending: rows.filter((row) => row.status === "PENDING").length,
      paid: rows.filter((row) => row.status === "PAID").length,
      synced: rows.filter((row) => row.status === "SYNCED").length,
      rejected: rows.filter((row) => row.status === "REJECTED").length,
      collected: rows.reduce((sum, row) => sum + money(row.amountPaid), 0),
    };
  });
  const selected = campaigns.find((campaign) => campaign.id === campaignId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admission reports"
        description="How many applied, paid and enrolled, per campaign."
        actions={
          <Link href="/admissions">
            <Button variant="outline">All campaigns</Button>
          </Link>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Campaign
          <select
            name="campaignId"
            defaultValue={campaignId}
            className="block h-10 w-72 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All campaigns</option>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.name} · {campaign.class.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
        >
          Show
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Applications", value: String(applicants.length) },
          { label: "Pending", value: String(byStatus.PENDING ?? 0) },
          { label: "Paid", value: String(byStatus.PAID ?? 0) },
          { label: "Enrolled", value: String(byStatus.SYNCED ?? 0) },
          { label: "Collected", value: formatCurrency(collected) },
          { label: "Locked", value: String(locked) },
        ].map((stat) => (
          <Card key={stat.label} className="p-4">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold">{stat.value}</p>
          </Card>
        ))}
      </div>

      {selected ? (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">
            {selected.name} · {selected.class.name}
          </h2>
          {byGroup.size === 0 ? (
            <p className="text-sm text-muted-foreground">No group was asked for on this campaign&apos;s form.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {[...byGroup.entries()].map(([group, count]) => (
                <Badge key={group} tone="neutral">
                  {group}: {count}
                </Badge>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      <Table>
        <THead>
          <TR>
            <TH>Campaign</TH>
            <TH>Class</TH>
            <TH>Applications</TH>
            <TH>Pending</TH>
            <TH>Paid</TH>
            <TH>Enrolled</TH>
            <TH>Rejected</TH>
            <TH>Collected</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {perCampaign.length === 0 ? (
            <EmptyRow colSpan={9} message="No campaign yet." />
          ) : (
            perCampaign.map((row) => (
              <TR key={row.campaign.id}>
                <TD className="font-medium">{row.campaign.name}</TD>
                <TD>{row.campaign.class.name}</TD>
                <TD>{row.total}</TD>
                <TD>{row.pending}</TD>
                <TD>{row.paid}</TD>
                <TD>{row.synced}</TD>
                <TD>{row.rejected}</TD>
                <TD>{formatCurrency(row.collected)}</TD>
                <TD className="text-right">
                  <Link
                    href={`/admissions/${row.campaign.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Open
                  </Link>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
