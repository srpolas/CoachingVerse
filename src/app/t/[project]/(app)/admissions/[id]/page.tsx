import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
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
  confirmAdmissionPayment,
  saveApplicant,
  syncApplicant,
} from "@/server/actions/admissions";
import {
  batchLockApplicants,
  toggleApplicantLock,
} from "@/server/actions/admissions-bulk";
import { CampaignSubjectsForm } from "@/components/admissions/campaign-subjects-form";
import { formatDate, money } from "@/lib/utils";

export const metadata = { title: "Admission campaign" };
export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  PAID: "bg-emerald-100 text-emerald-800",
  SYNCED: "bg-indigo-100 text-indigo-800",
  REJECTED: "bg-rose-100 text-rose-800",
};

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string; id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { project: slug, id } = await params;
  const { status = "ALL" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "Admissions", "edit");
  const canAdd = await canUser(session, "Admissions", "add");

  const campaign = await prisma.admissionCampaign.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: { select: { name: true } },
      form: { select: { name: true, config: true } },
      subjects: { select: { subjectId: true } },
    },
  });
  if (!campaign) notFound();

  const applicants = await prisma.admissionApplicant.findMany({
    where: {
      projectId: project.id,
      campaignId: campaign.id,
      deletedAt: null,
      ...(status !== "ALL" ? { status: status as "PENDING" | "PAID" | "SYNCED" | "REJECTED" } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  const counts: Record<string, number> = {
    PENDING: 0,
    PAID: 0,
    SYNCED: 0,
    REJECTED: 0,
  };
  for (const applicant of applicants) counts[applicant.status] += 1;

  const classSubjects = canEdit
    ? await prisma.subject.findMany({
        where: { projectId: project.id, classId: campaign.classId, deletedAt: null, status: true },
        orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={campaign.name}
        description={`${campaign.class.name} · fee ${money(Number(campaign.fee))} · ${
          campaign.isPublished ? "published" : "draft"
        }`}
        actions={
          <>
            <Link href={`/admissions/reports?campaignId=${campaign.id}`}>
              <Button variant="outline">Reports</Button>
            </Link>
            {canAdd ? (
              <Link href={`/admissions/new-enrol?campaignId=${campaign.id}`}>
                <Button variant="outline">New enrol</Button>
              </Link>
            ) : null}
            <Link href="/admissions">
              <Button variant="outline">All campaigns</Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        {(["PENDING", "PAID", "SYNCED", "REJECTED"] as const).map((key) => (
          <Card key={key} className="p-4">
            <p className="text-xs text-muted-foreground">{key}</p>
            <p className="text-xl font-semibold">{counts[key]}</p>
          </Card>
        ))}
      </div>

      {canEdit ? (
        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold">Subjects offered</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            The subjects an applicant may ask for on this campaign.
          </p>
          <CampaignSubjectsForm
            campaignId={campaign.id}
            subjects={classSubjects}
            chosen={campaign.subjects.map((row) => row.subjectId)}
          />
        </Card>
      ) : null}

      {canEdit ? (
        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold">Lock the applications</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            A locked application can no longer be edited by the applicant or by
            the office until it is unlocked.
          </p>
          <RecordForm
            action={batchLockApplicants}
            submitLabel="Apply to the campaign"
            hidden={{ campaignId: campaign.id }}
            fields={[
              {
                name: "status",
                label: "Which applications",
                type: "select",
                options: [
                  { value: "", label: "All of them" },
                  { value: "PENDING", label: "Pending only" },
                  { value: "PAID", label: "Paid only" },
                  { value: "SYNCED", label: "Enrolled only" },
                ],
                defaultValue: "",
              },
              {
                name: "locked",
                label: "Lock or unlock",
                type: "select",
                options: [
                  { value: "true", label: "Lock" },
                  { value: "false", label: "Unlock" },
                ],
                defaultValue: "true",
              },
            ]}
          />
        </Card>
      ) : null}

      {canAdd ? (
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Add an applicant</h2>
          <RecordForm
            action={saveApplicant}
            submitLabel="Add applicant"
            hidden={{ campaignId: campaign.id }}
            fields={[
              { name: "name", label: "Name", required: true },
              { name: "mobile", label: "Mobile", required: true },
              { name: "guardianMobile", label: "Guardian mobile" },
              { name: "email", label: "Email", type: "email" },
            ]}
          />
        </Card>
      ) : null}

      <form method="get" className="flex flex-wrap items-center gap-2">
        <Select name="status" defaultValue={status} className="w-44">
          <option value="ALL">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="SYNCED">Enrolled</option>
          <option value="REJECTED">Rejected</option>
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Applicant</TH>
            <TH>Mobile</TH>
            <TH>Applied</TH>
            <TH>Paid</TH>
            <TH>Status</TH>
            {canEdit ? <TH>Actions</TH> : null}
          </TR>
        </THead>
        <TBody>
          {applicants.length === 0 ? (
            <EmptyRow colSpan={canEdit ? 6 : 5} message="No applicants in this view." />
          ) : (
            applicants.map((applicant) => (
              <TR key={applicant.id}>
                <TD>
                  <p className="font-medium">
                    {applicant.name}
                    {applicant.isLocked ? (
                      <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase">
                        Locked
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Ref {applicant.id.slice(-8).toUpperCase()}
                    {applicant.studentCode ? ` · ${applicant.studentCode}` : ""}
                  </p>
                </TD>
                <TD className="font-mono text-xs">{applicant.mobile}</TD>
                <TD className="text-xs">{formatDate(applicant.createdAt)}</TD>
                <TD>{applicant.status === "PENDING" ? "—" : money(Number(applicant.amountPaid))}</TD>
                <TD>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      STATUS_STYLE[applicant.status] ?? "bg-muted"
                    }`}
                  >
                    {applicant.status}
                  </span>
                </TD>
                {canEdit ? (
                  <TD>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`/admissions/${campaign.id}/print?applicant=${applicant.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Print
                      </Link>
                      <ConfirmForm
                        action={toggleApplicantLock}
                        hidden={{
                          id: applicant.id,
                          locked: applicant.isLocked ? "false" : "true",
                        }}
                        confirmText={
                          applicant.isLocked
                            ? `Unlock the application of ${applicant.name}?`
                            : `Lock the application of ${applicant.name}?`
                        }
                        variant="ghost"
                      >
                        {applicant.isLocked ? "Unlock" : "Lock"}
                      </ConfirmForm>
                      {applicant.status === "PENDING" ? (
                        <details className="text-xs">
                          <summary className="cursor-pointer font-medium text-primary">
                            Record payment
                          </summary>
                          <div className="mt-2">
                            <RecordForm
                              action={confirmAdmissionPayment}
                              submitLabel="Save payment"
                              hidden={{ id: applicant.id }}
                              fields={[
                                { name: "txnId", label: "Transaction ID", required: true },
                                {
                                  name: "amount",
                                  label: "Amount",
                                  type: "number",
                                  min: 0,
                                  step: "0.01",
                                  required: true,
                                  defaultValue: Number(campaign.fee),
                                },
                              ]}
                            />
                          </div>
                        </details>
                      ) : null}
                      {applicant.status === "PAID" ? (
                        <ConfirmForm
                          action={syncApplicant}
                          hidden={{ id: applicant.id }}
                          confirmText={`Enrol ${applicant.name} as a student?`}
                          variant="outline"
                        >
                          Enrol
                        </ConfirmForm>
                      ) : null}
                    </div>
                  </TD>
                ) : null}
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
