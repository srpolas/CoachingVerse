import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { getQuotaUsage } from "@/lib/quota";
import { saveOrgSettings } from "@/server/actions/settings";
import { money } from "@/lib/utils";

export const metadata = { title: "Settings" };

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [settings, usage] = await Promise.all([
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
    getQuotaUsage(project.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Organization profile, branding and attendance thresholds."
        actions={
          <Link
            href="/settings/billing"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
          >
            Subscription &amp; quotas <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Logo", url: settings?.logoUrl },
          { label: "Report header", url: settings?.headerUrl },
          { label: "Principal signature", url: settings?.signatureUrl },
          { label: "Seal", url: settings?.sealUrl },
        ].map((asset) => (
          <Card key={asset.label} className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {asset.label}
            </p>
            {asset.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={asset.url}
                alt={asset.label}
                className="mt-2 h-20 w-full rounded-lg border border-border bg-white object-contain p-1"
              />
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">Not uploaded</p>
            )}
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization profile</CardTitle>
        </CardHeader>
        <CardContent>
          <RecordForm
            action={saveOrgSettings}
            submitLabel="Save settings"
            fields={[
              {
                name: "orgName",
                label: "Organization name",
                required: true,
                defaultValue: settings?.orgName ?? project.name,
              },
              { name: "eiin", label: "EIIN", defaultValue: settings?.eiin ?? "" },
              { name: "phone", label: "Phone", defaultValue: settings?.phone ?? "" },
              { name: "email", label: "Email", type: "email", defaultValue: settings?.email ?? "" },
              { name: "website", label: "Website", defaultValue: settings?.website ?? "" },
              {
                name: "address",
                label: "Address",
                type: "textarea",
                fullWidth: true,
                defaultValue: settings?.address ?? "",
              },
              {
                name: "principalName",
                label: "Principal name",
                defaultValue: settings?.principalName ?? "",
              },
              {
                name: "convenerName",
                label: "Convener name",
                defaultValue: settings?.convenerName ?? "",
              },
              {
                name: "collegiatePct",
                label: "Collegiate threshold (%)",
                type: "number",
                step: "0.01",
                defaultValue: money(settings?.collegiatePct ?? 75),
              },
              {
                name: "nonCollegiatePct",
                label: "Non-collegiate threshold (%)",
                type: "number",
                step: "0.01",
                defaultValue: money(settings?.nonCollegiatePct ?? 60),
              },
              { name: "logo", label: "Upload logo", type: "file", fullWidth: true },
              { name: "header", label: "Upload report header", type: "file", fullWidth: true },
              { name: "signature", label: "Upload signature", type: "file", fullWidth: true },
              { name: "seal", label: "Upload seal", type: "file", fullWidth: true },
            ]}
            intro={
              <p className="text-sm text-muted-foreground">
                Seat usage: {usage.students}/{usage.studentQuota} students ·{" "}
                {usage.teachers}/{usage.teacherQuota} teachers. Manage quotas on
                the billing page.
              </p>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
