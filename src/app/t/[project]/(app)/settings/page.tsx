import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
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
import {
  generatePartnerApiKey,
  importStudentsCsv,
  saveOrgSettings,
} from "@/server/actions/settings";
import { TenantSettingsForm } from "@/components/settings/tenant-settings-form";
import { loadAdmitCardSettings } from "@/lib/exam-documents";
import { loadCarryPercent } from "@/lib/tenant-settings";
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

  const [settings, usage, admitCard, carryPercent] = await Promise.all([
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
    getQuotaUsage(project.id),
    loadAdmitCardSettings(project.id),
    loadCarryPercent(project.id),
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
              {
                name: "smsApiUrl",
                label: "SMS gateway URL",
                fullWidth: true,
                defaultValue: settings?.smsApiUrl ?? "",
              },
              {
                name: "smsApiKey",
                label: "SMS gateway key",
                fullWidth: true,
                defaultValue: settings?.smsApiKey ?? "",
              },
              {
                name: "smsSenderId",
                label: "SMS sender ID",
                defaultValue: settings?.smsSenderId ?? "",
              },
              {
                name: "attendanceApiUrl",
                label: "Attendance machine API URL",
                fullWidth: true,
                defaultValue: settings?.attendanceApiUrl ?? "",
              },
              {
                name: "attendanceApiKey",
                label: "Attendance machine API key",
                fullWidth: true,
                defaultValue: settings?.attendanceApiKey ?? "",
              },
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

      <Card id="class-tests">
        <CardHeader>
          <CardTitle>Class tests</CardTitle>
          <p className="text-sm text-muted-foreground">
            How class tests feed the main exam they are linked to.
          </p>
        </CardHeader>
        <CardContent>
          <TenantSettingsForm
            group="classTest"
            submitLabel="Save class test settings"
            fields={[
              {
                name: "carryPercent",
                label: "Share of the class-test average carried into the exam (%)",
                type: "number",
                min: 1,
                max: 100,
                step: "0.01",
                required: true,
                defaultValue: carryPercent,
                hint: "100 carries the whole average. The exam page carries class tests in with this share.",
              },
            ]}
          />
        </CardContent>
      </Card>

      <Card id="admit-cards">
        <CardHeader>
          <CardTitle>Admit cards</CardTitle>
          <p className="text-sm text-muted-foreground">
            What appears on an admit card, the paper it prints on, and whether
            students may download their own.
          </p>
        </CardHeader>
        <CardContent>
          <TenantSettingsForm
            group="admitCard"
            submitLabel="Save admit card settings"
            fields={[
              {
                name: "showHeader",
                label: "Show the institution header",
                type: "checkbox",
                defaultValue: admitCard.showHeader,
              },
              {
                name: "showAddress",
                label: "Show the address and contact",
                type: "checkbox",
                defaultValue: admitCard.showAddress,
              },
              {
                name: "showPhoto",
                label: "Show the student photo",
                type: "checkbox",
                defaultValue: admitCard.showPhoto,
              },
              {
                name: "enableDownload",
                label: "Let students download their own card",
                type: "checkbox",
                defaultValue: admitCard.enableDownload,
              },
              {
                name: "pageSize",
                label: "Paper size",
                type: "select",
                options: [
                  { value: "A4", label: "A4" },
                  { value: "Letter", label: "Letter" },
                  { value: "Legal", label: "Legal" },
                ],
                defaultValue: admitCard.pageSize,
              },
              {
                name: "margin",
                label: "Print margin",
                placeholder: "10mm",
                hint: "A size such as 10mm, 1cm or 0.5in",
                defaultValue: admitCard.margin,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data &amp; integrations</CardTitle>
          <p className="text-sm text-muted-foreground">
            Backup, CSV import/export and the partner API key.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <p className="text-sm font-medium">Partner API key</p>
            <p className="font-mono text-xs text-muted-foreground">
              {settings?.partnerApiKey
                ? `cv_…${settings.partnerApiKey.slice(-6)}`
                : "Not generated yet"}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <form action={generatePartnerApiKey}>
                <Button type="submit" variant="outline">
                  {settings?.partnerApiKey ? "Rotate key" : "Generate key"}
                </Button>
              </form>
              <Link
                href="/portal/api-docs"
                className="text-sm font-medium text-primary hover:underline"
              >
                API documentation
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              Rotating the key invalidates the previous one immediately.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Backup &amp; export</p>
            <div className="flex flex-wrap gap-3 text-sm">
              <a
                href="/api/tenant/backup"
                className="rounded-lg border border-border bg-background px-3 py-2 font-medium hover:bg-muted"
              >
                Download JSON backup
              </a>
              {[
                ["students", "Students CSV"],
                ["teachers", "Teachers CSV"],
                ["staffs", "Staff CSV"],
              ].map(([kind, label]) => (
                <a
                  key={kind}
                  href={`/api/tenant/export?kind=${kind}`}
                  className="rounded-lg border border-border bg-background px-3 py-2 font-medium hover:bg-muted"
                >
                  {label}
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Import students from CSV</p>
            <RecordForm
              action={importStudentsCsv}
              submitLabel="Import students"
              fields={[
                {
                  name: "file",
                  label: "CSV file",
                  type: "file",
                  accept: ".csv,text/csv",
                  required: true,
                },
              ]}
            />
            <p className="text-xs text-muted-foreground">
              Headers: name, code, roll, class, section, guardianName,
              guardianMobile, mobile. Existing codes are skipped.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
