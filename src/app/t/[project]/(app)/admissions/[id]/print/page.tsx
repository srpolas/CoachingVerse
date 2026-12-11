import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Print application" };

const LABELS: Record<string, string> = {
  name: "Name",
  mobile: "Mobile",
  guardianMobile: "Guardian mobile",
  email: "Email",
  fatherName: "Father's name",
  motherName: "Mother's name",
  dob: "Date of birth",
  gender: "Gender",
  religion: "Religion",
  presentAddress: "Present address",
  permanentAddress: "Permanent address",
  previousInstituteName: "Previous institute",
  classRegistrationNumber: "Registration number",
  boardRoll: "Board roll",
  group: "Group",
  session: "Session",
  roll: "Class roll",
};

export default async function PrintApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string; id: string }>;
  searchParams: Promise<{ applicant?: string }>;
}) {
  const { project: slug, id } = await params;
  const { applicant: applicantId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const campaign = await prisma.admissionCampaign.findFirst({
    where: { id, projectId: project.id, deletedAt: null },
    include: {
      class: { select: { name: true } },
      applicants: {
        where: { id: applicantId, projectId: project.id },
        take: 1,
      },
    },
  });
  const applicant = campaign?.applicants[0];
  if (!campaign || !applicant) notFound();

  const answers =
    applicant.form && typeof applicant.form === "object" && "answers" in applicant.form
      ? ((applicant.form as { answers?: Record<string, string> }).answers ?? {})
      : {};
  const settings = project.settings;
  const rows: Array<[string, string]> = [
    ["Name", applicant.name],
    ["Mobile", applicant.mobile],
    ["Guardian mobile", applicant.guardianMobile ?? "—"],
    ["Email", applicant.email ?? "—"],
    ...Object.entries(answers)
      .filter(([, value]) => value !== "")
      .map(([key, value]): [string, string] => [
        LABELS[key] ?? key.replace(/_/g, " "),
        String(value),
      ]),
    ["Status", applicant.status],
  ];

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Print application"
          description={`${applicant.name} · ${campaign.name}`}
          actions={<PrintButton label="Print application" />}
        />
      </div>

      <PageSetup size="A4 portrait" margin="15mm" />
      <div className="print-sheet mx-auto max-w-[180mm] text-slate-900">
        <div className="border-b-2 border-slate-800 pb-3 text-center">
          {settings?.headerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.headerUrl} alt={settings.orgName} className="mx-auto max-h-24 w-auto" />
          ) : (
            <>
              {settings?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.logoUrl} alt="" className="mx-auto mb-1 h-14 w-14 object-contain" />
              ) : null}
              <p className="text-xl font-bold uppercase">{settings?.orgName ?? project.name}</p>
              {settings?.address ? <p className="text-xs">{settings.address}</p> : null}
            </>
          )}
          <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
            Admission application
          </p>
          <p className="mt-1 text-sm font-medium">
            {campaign.name} · {campaign.class.name}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
          <p>
            <span className="text-slate-500">Reference:</span>{" "}
            <span className="font-semibold">{applicant.id.slice(-8).toUpperCase()}</span>
          </p>
          <p className="text-right">
            <span className="text-slate-500">Applied:</span> {formatDate(applicant.createdAt)}
          </p>
          <p>
            <span className="text-slate-500">Fee:</span>{" "}
            {Number(campaign.fee).toFixed(2)}
          </p>
          <p className="text-right">
            <span className="text-slate-500">Paid:</span>{" "}
            {Number(applicant.amountPaid).toFixed(2)}
          </p>
        </div>

        <table className="print-table mt-4 w-full text-sm">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <td className="w-56 font-semibold capitalize">{label}</td>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {applicant.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={applicant.photoUrl}
            alt={applicant.name}
            className="mt-4 h-28 w-24 border border-slate-400 object-cover"
          />
        ) : null}

        <p className="mt-6 text-xs text-slate-600">
          Printed {formatDateTime(new Date())} ·{" "}
          {applicant.isLocked ? "Locked application" : "Open application"}
        </p>

        <div className="mt-12 flex justify-between text-xs">
          <p className="border-t border-slate-500 pt-1">Applicant&apos;s signature</p>
          <p className="border-t border-slate-500 pt-1">Received by</p>
        </div>
      </div>
    </div>
  );
}
