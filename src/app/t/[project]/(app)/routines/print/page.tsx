import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { ReportFilters } from "@/components/results/report-filters";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { loadExamDocuments } from "@/lib/exam-documents";
import { dateStamp, dayName, routineFor, timeRange } from "@/lib/exam-sheets";
import { reportOptions, reportOrg } from "@/lib/report-data";

export const metadata = { title: "Print routine" };

export default async function RoutinePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; examId?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  if (examId && !data) notFound();

  const rows = (data?.subjects ?? [])
    .map((subject) => ({
      subject,
      routine: routineFor(data?.routines ?? [], subject.subjectId, null),
    }))
    .filter((row) => row.routine?.examDate)
    .sort(
      (a, b) =>
        a.routine!.examDate!.getTime() - b.routine!.examDate!.getTime() ||
        (a.routine!.startTime ?? "").localeCompare(b.routine!.startTime ?? ""),
    );
  const org = data ? await reportOrg(project.id) : null;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Print routine"
          description="The exam schedule to put up on the notice board."
          actions={rows.length > 0 ? <PrintButton /> : undefined}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId: "", group: "" }}
          showSection={false}
          showGroup={false}
          submitLabel="Load routine"
        />
      </div>

      {data ? (
        rows.length === 0 ? (
          <EmptyState
            title="No dates announced"
            description="Give the subjects their exam dates on the routines page first."
          />
        ) : (
          <>
            <PageSetup size="A4 portrait" margin="15mm" />
            <div className="print-sheet mx-auto max-w-[180mm] text-slate-900">
              <div className="border-b-2 border-slate-800 pb-3 text-center">
                {org?.headerUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={org.headerUrl}
                    alt={org?.name || project.name}
                    className="mx-auto max-h-28 w-auto"
                  />
                ) : (
                  <>
                    {org?.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={org.logoUrl}
                        alt=""
                        className="mx-auto mb-1 h-14 w-14 object-contain"
                      />
                    ) : null}
                    <p className="text-xl font-bold uppercase leading-tight">
                      {org?.name || project.name}
                    </p>
                    {org?.address ? <p className="text-xs">{org.address}</p> : null}
                  </>
                )}
                <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
                  Exam routine
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.exam.sheetName} · {data.exam.className}
                </p>
              </div>

              <table className="print-table mt-5 w-full text-sm">
                <thead>
                  <tr>
                    <th className="w-24">Date</th>
                    <th className="w-24">Day</th>
                    <th className="text-left">Subject</th>
                    <th className="w-16">Code</th>
                    <th className="w-44">Time</th>
                    <th className="w-20">Room</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ subject, routine }) => (
                    <tr key={subject.subjectId}>
                      <td>{dateStamp(routine!.examDate!)}</td>
                      <td>{dayName(routine!.examDate!)}</td>
                      <td className="text-left font-medium">{subject.name}</td>
                      <td>{subject.code ?? "—"}</td>
                      <td>{timeRange(routine!.startTime, routine!.endTime)}</td>
                      <td>{routine!.roomNo ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-6 text-center text-xs">
                Students must bring their admit card and reach the hall 15
                minutes before the exam starts.
              </p>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
