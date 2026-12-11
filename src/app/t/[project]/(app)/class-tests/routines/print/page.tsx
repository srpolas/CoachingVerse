import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { dateStamp, dayName, formatClock } from "@/lib/exam-sheets";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";

export const metadata = { title: "Print class test routine" };

type Query = { classId?: string; examId?: string; houseId?: string; suffix?: string };

export default async function ClassTestRoutinePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "", houseId = "", suffix = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const data = classId && examId
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  if (examId && !data) notFound();
  const org = data ? await reportOrg(project.id) : null;
  const sectionName = houseId
    ? (options.sections.find((section) => section.id === houseId)?.label ?? null)
    : null;
  const routine = suffix || (data && data.tests.length > 0 ? "Class test" : "");

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Print class test routine"
          description="The class-test schedule to put up on the notice board."
          actions={data && data.tests.length > 0 ? <PrintButton /> : undefined}
        />
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Load routine"
        />
        <ClassTestTabs active="routine" query={{ classId, examId, houseId, suffix }} />
      </div>

      {data ? (
        data.tests.length === 0 ? (
          <EmptyState
            title="No class tests in this routine"
            description="Schedule a routine first, or choose another routine name."
          />
        ) : (
          <>
            <PageSetup size="A4 portrait" margin="15mm" />
            <div className="print-sheet mx-auto max-w-[180mm] text-slate-900">
              <div className="border-b-2 border-slate-800 pb-3 text-center">
                {org?.headerUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={org.headerUrl} alt={org.name || project.name} className="mx-auto max-h-28 w-auto" />
                ) : (
                  <>
                    {org?.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={org.logoUrl} alt="" className="mx-auto mb-1 h-14 w-14 object-contain" />
                    ) : null}
                    <p className="text-xl font-bold uppercase leading-tight">{org?.name || project.name}</p>
                    {org?.address ? <p className="text-xs">{org.address}</p> : null}
                  </>
                )}
                <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
                  Class test routine{routine ? ` · ${routine}` : ""}
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.exam.sheetName} · {data.className}
                  {sectionName ? ` · ${sectionName}` : ""}
                </p>
              </div>

              <table className="print-table mt-5 w-full text-sm">
                <thead>
                  <tr>
                    <th className="w-10">Sl</th>
                    <th className="w-24">Date</th>
                    <th className="w-24">Day</th>
                    <th className="w-36">Time</th>
                    <th className="text-left">Subject Name</th>
                    <th className="w-20">Code</th>
                    <th className="w-16">Room</th>
                    <th className="w-16">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tests.map((test, index) => (
                    <tr key={test.id}>
                      <td className="text-center">{index + 1}</td>
                      <td className="font-semibold">
                        {test.testDate ? dateStamp(new Date(test.testDate)) : "—"}
                      </td>
                      <td>{test.testDate ? dayName(new Date(test.testDate)) : "—"}</td>
                      <td>
                        {test.startTime
                          ? `${formatClock(test.startTime)}${test.endTime ? ` – ${formatClock(test.endTime)}` : ""}`
                          : "As scheduled"}
                      </td>
                      <td className="text-left font-semibold">{test.subjectName}</td>
                      <td className="text-center">{test.subjectCode ?? "-"}</td>
                      <td className="text-center">{test.roomNo ?? "-"}</td>
                      <td className="text-center">{test.fullMark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-6 text-center text-xs">
                Bring your own pen, pencil and admit card. Reach the room 15
                minutes before the test starts.
              </p>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
