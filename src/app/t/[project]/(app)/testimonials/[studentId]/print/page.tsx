import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Print testimonial" };

export default async function TestimonialPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string; studentId: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const { project: slug, studentId } = await params;
  const { type = "exam" } = await searchParams;
  const kind = ["exam", "general", "tc"].includes(type) ? type : "exam";
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const student = await prisma.student.findFirst({
    where: { id: studentId, projectId: project.id, deletedAt: null },
    include: {
      class: { select: { name: true } },
      house: { select: { name: true } },
    },
  });
  if (!student) notFound();
  const settings = project.settings;
  const title =
    kind === "tc" ? "Transfer certificate" : kind === "general" ? "Character certificate" : "Testimonial";

  const body =
    kind === "tc"
      ? `This is to certify that ${student.name}, roll ${student.roll}, ${student.class.name}${student.house ? ` (${student.house.name})` : ""}, is a bona fide student of this institution. The transfer certificate is issued on ${student.tcDate ? formatDate(student.tcDate) : "request"}${
          student.tcReason ? ` for the reason: ${student.tcReason}.` : "."
        }`
      : kind === "general"
        ? `This is to certify that ${student.name}, roll ${student.roll}, ${student.class.name}${student.house ? ` (${student.house.name})` : ""}, is a student of this institution. To the best of our knowledge, they bear a good moral character and are not involved in any disciplinary case.`
        : `This is to certify that ${student.name}, roll ${student.roll}, ${student.class.name}${student.house ? ` (${student.house.name})` : ""}, appeared in the ${student.publicExamName ?? "public examination"}${
            student.publicExamGroup ? ` (${student.publicExamGroup})` : ""
          } in ${student.publicExamPassingYear ?? "—"} and obtained ${
            student.publicExamGpa ? `GPA ${student.publicExamGpa}` : student.publicExamGrade ?? "the recorded grade"
          } (roll ${student.publicExamRoll ?? "—"}${student.publicExamRegistration ? `, registration ${student.publicExamRegistration}` : ""}).`;

  const memo =
    kind === "tc"
      ? null
      : kind === "general"
        ? student.generalTestimonialMemo
        : student.testimonialSerial;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={`Print ${title.toLowerCase()}`}
          description={`${student.name} · ${student.code}`}
          actions={<PrintButton label="Print document" />}
        />
      </div>

      <PageSetup size="A4 portrait" margin="20mm" />
      <div className="print-sheet mx-auto max-w-[170mm] text-slate-900">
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
        </div>

        <p className="mt-6 text-center text-lg font-semibold uppercase tracking-wide">{title}</p>
        {memo ? <p className="text-center text-xs text-slate-600">Memo: {memo}</p> : null}

        <p className="mt-8 text-justify text-sm leading-7">{body}</p>

        {kind === "exam" ? (
          <table className="print-table mt-6 w-full text-sm">
            <tbody>
              <tr>
                <td className="w-56 font-semibold">Student ID</td>
                <td>{student.code}</td>
              </tr>
              <tr>
                <td className="font-semibold">Session</td>
                <td>{student.publicExamSession ?? student.session ?? "—"}</td>
              </tr>
              <tr>
                <td className="font-semibold">Board roll</td>
                <td>{student.boardRoll ?? student.publicExamRoll ?? "—"}</td>
              </tr>
              <tr>
                <td className="font-semibold">Registration</td>
                <td>{student.boardRegistration ?? student.publicExamRegistration ?? "—"}</td>
              </tr>
            </tbody>
          </table>
        ) : null}

        <div className="mt-16 flex justify-between text-xs">
          <p className="border-t border-slate-500 pt-1">
            Issued {kind === "general" && student.generalTestimonialDate ? formatDate(student.generalTestimonialDate) : kind === "exam" && student.testimonialDate ? formatDate(student.testimonialDate) : "on request"}
          </p>
          <p className="w-48 border-t border-slate-500 pt-1 text-center">
            {settings?.principalName ?? "Principal"}
          </p>
        </div>
      </div>
    </div>
  );
}
