import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { documentFilters } from "@/lib/exam-documents";
import { filterStudents } from "@/lib/exam-sheets";
import { classTestStandings, reportedSubjects, formatAverage, testCell } from "@/lib/class-test-reports";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";

export const metadata = { title: "Class test tabulation sheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
  group?: string;
  gender?: string;
  religion?: string;
  startRoll?: string;
  endRoll?: string;
};

export default async function ClassTestTabulationPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    classId = "",
    examId = "",
    houseId = "",
    suffix = "",
    group = "",
    gender = "",
    religion = "",
    startRoll = "",
    endRoll = "",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const data = classId && examId
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  if (examId && !data) notFound();

  const filters = documentFilters({ houseId, group, gender, religion, startRoll, endRoll });
  const students = data
    ? filterStudents(data.students, filters)
    : [];
  const org = data ? await reportOrg(project.id) : null;
  const subjects = data ? reportedSubjects(data.standings ?? []) : [];
  const standings = data ? classTestStandings(data.tests, data.marks, students, subjects) : [];

  const testIds = data?.tests.map((test) => test.id) ?? [];
  const routineName = suffix || "All routines";

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Class test tabulation sheet"
          description="One row per student with the average mark of each test, summed into a total and a position."
          actions={students.length > 0 ? <PrintButton label="Print sheet" /> : undefined}
        />
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Show sheet"
        >
          <DocumentFilterControls value={{ gender, religion, startRoll, endRoll }} rolls />
        </ClassTestFilters>
        <ClassTestTabs active="reports" query={{ classId, examId, houseId, suffix }} />
      </div>

      {data ? (
        students.length === 0 ? (
          <EmptyState title="No students to list" description="No active student matches these filters." />
        ) : (
          <>
            <p className="no-print text-sm text-muted-foreground">
              {students.length} student{students.length === 1 ? "" : "s"} · {subjects.length}{" "}
              subject{subjects.length === 1 ? "" : "s"} · {routineName} · landscape A4
            </p>
            <PageSetup size="A4 landscape" margin="10mm" />
            <div className="print-sheet mx-auto max-w-[277mm]">
              <div className="border-b-2 border-slate-800 pb-3 text-center text-slate-900">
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
                    {org?.phone ? <p className="text-xs">Phone: {org.phone}</p> : null}
                  </>
                )}
                <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
                  Class Test Tabulation Sheet
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.exam.sheetName} · {data.className}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-x-6 text-sm">
                  <p><span className="font-semibold">Routine:</span> {routineName}</p>
                  <p><span className="font-semibold">Section:</span> {houseId ? (options.sections.find((s) => s.id === houseId)?.label ?? "N/A") : "All"}</p>
                  <p><span className="font-semibold">Group:</span> {filters.group ? groupLabel(filters.group) : "All"}</p>
                </div>
              </div>

              <table className="print-table mt-4 w-full text-xs">
                <thead>
                  <tr>
                    <th className="w-8">Sl</th>
                    <th className="text-left">Student Name</th>
                    <th className="w-10">Roll</th>
                    {subjects.map((subject, index) => (
                      <th key={index} className="min-w-24">
                        {subject.name}
                        {subject.code && <span className="block text-[9px] text-muted-foreground">{subject.code}</span>}
                      </th>
                    ))}
                    <th className="w-16 font-semibold">Total</th>
                    <th className="w-14">Position</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((row, index) => (
                    <tr key={row.student.id}>
                      <td className="text-center">{index + 1}</td>
                      <td className="text-left">{row.student.name}</td>
                      <td className="text-center">{row.student.roll}</td>
                      {subjects.map((subject) => {
                        const subj = row.subjects.find((s) => s.subjectId === subject.subjectId);
                        return (
                          <td key={subject.subjectId} className="text-center">
                            {subj ? formatAverage(subj.average) : "—"}
                          </td>
                        );
                      })}
                      <td className="font-semibold text-center">{formatAverage(row.total)}</td>
                      <td className="text-center">{row.classPosition === 0 ? "—" : `${row.classPosition}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
