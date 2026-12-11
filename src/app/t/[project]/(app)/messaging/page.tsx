import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { sendMessages } from "@/server/actions/messaging";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Messaging" };
export const dynamic = "force-dynamic";

export default async function MessagingPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ template?: string }>;
}) {
  const slug = (await params).project;
  const { template = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canSend = await canUser(session, "Messaging", "add");

  const [classes, houses, templates, logs, setting] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null },
      include: { class: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.messageTemplate.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
    }),
    prisma.messageLog.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
  ]);

  const selectedTemplate = templates.find((row) => row.id === template);
  const gatewayConfigured = Boolean(
    process.env.SMS_API_URL || setting?.smsApiUrl,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Messaging"
        description="Send SMS or WhatsApp messages with merge tags, and review delivery."
        actions={
          <>
            <Link href="/messaging/results">
              <Button variant="outline">Send results</Button>
            </Link>
            <Link href="/messaging/reports">
              <Button variant="outline">Delivery report</Button>
            </Link>
            <Link href="/messaging/templates">
              <Button variant="outline">Templates</Button>
            </Link>
          </>
        }
      />

      {!gatewayConfigured ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No messaging gateway is configured. Messages will be logged as failed
          until an administrator sets the gateway URL and key in Settings.
        </p>
      ) : null}

      {canSend ? (
        <RecordForm
          action={sendMessages}
          submitLabel="Send messages"
          fields={[
            {
              name: "channel",
              label: "Channel",
              type: "select",
              defaultValue: "SMS",
              options: [
                { value: "SMS", label: "SMS" },
                { value: "WHATSAPP", label: "WhatsApp" },
              ],
            },
            {
              name: "audience",
              label: "Audience",
              type: "select",
              required: true,
              options: [
                { value: "", label: "Select audience" },
                { value: "STUDENT", label: "Students (guardian mobile)" },
                { value: "TEACHER", label: "Teachers" },
                { value: "STAFF", label: "Staff" },
              ],
            },
            {
              name: "classId",
              label: "Limit to class (optional)",
              type: "select",
              options: [
                { value: "", label: "All classes" },
                ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
              ],
            },
            {
              name: "houseId",
              label: "Limit to section (optional)",
              type: "select",
              options: [
                { value: "", label: "All sections" },
                ...houses.map((house) => ({
                  value: house.id,
                  label: `${house.class.name} — ${house.name}`,
                })),
              ],
            },
            {
              name: "body",
              label: "Message",
              type: "textarea",
              required: true,
              fullWidth: true,
              defaultValue: selectedTemplate?.body ?? "",
              hint:
                "Merge tags: {StudentName} {StudentCode} {Roll} {ClassName} {SectionName} {Balance} {TeacherName} {StaffName} {Date}",
            },
          ]}
        />
      ) : null}

      {templates.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Templates</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {templates.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/messaging?template=${row.id}`}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 hover:bg-muted"
                >
                  {row.name} <span className="text-xs text-muted-foreground">({row.channel})</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Recent messages</h2>
        <Table>
          <THead>
            <TR>
              <TH>When</TH>
              <TH>Channel</TH>
              <TH>Recipient</TH>
              <TH>Message</TH>
              <TH>Status</TH>
            </TR>
          </THead>
          <TBody>
            {logs.length === 0 ? (
              <EmptyRow colSpan={5} message="No messages sent yet." />
            ) : (
              logs.map((log) => (
                <TR key={log.id}>
                  <TD className="whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </TD>
                  <TD>{log.channel}</TD>
                  <TD className="font-mono text-xs">{log.recipient}</TD>
                  <TD className="max-w-sm whitespace-normal text-xs">
                    {log.body}
                    {log.error ? (
                      <span className="mt-1 block text-rose-700">{log.error}</span>
                    ) : null}
                  </TD>
                  <TD>{log.status}</TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </section>
    </div>
  );
}
