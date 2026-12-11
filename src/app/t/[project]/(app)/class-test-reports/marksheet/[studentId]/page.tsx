import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { documentFilters } from "@/lib/exam-documents";
import { filterStudents, takesSubject } from "@/lib/exam-sheets";
import { classTestStandings, reportedSubjects, formatAverage, testCell } from "@/lib/class-test-reports";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";

export const metadata = { title: "Class test marksheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
  group?: string;
  studentId?: string;
  startRoll?: string;
  endRoll?: string;
};

export default async function ClassTestMarksheetPage({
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
    studentId = "",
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

  const filters = documentFilters({ houseId, group });
  const students = data
    ? filterStudents(data.students, filters)
    : [];
  const org = data ? await reportOrg(project.id) : null;
  const subjects = data ? reportedSubjects(data.standings ?? []) : [];
  const standings = data ? classTestStandings(data.tests, data.marks, students, subjects) : [];
  const student = studentId ? standings.find((row) => row.student.id === studentId) : null;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Class test marksheet"
          description="A student's mark sheet for the class test routine, with per-test marks, averages and positions."
          actions={student ? <PrintButton label="Print marksheet" /> : undefined}
        />
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Show marksheet"
        >
          <DocumentFilterControls value={{ startRoll, endRoll }} rolls />
        </ClassTestFilters>
        <ClassTestTabs active="reports" query={{ classId, examId, houseId, suffix }} />
      </div>

      {data ? (
        !student ? (
          <EmptyState
            title={studentId ? "Student not found" : "Choose a student"}
            description={studentId
              ? "No student with that ID matches these filters."
              : "Select a student from the list, or open a single student's marksheet."}
          />
        ) : (
          <>
            <div className="no-print flex flex-wrap items-center gap-2">
              <Link href={`/class-test-reports/marksheet?classId=${classId}&examId=${examId}&houseId=${houseId}&suffix=${suffix}&group=${group}&studentId=${student.student.id}`}>
                <button type="button" className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted">
                  Print all marksheets
                </button>
              </Link>
            </div>

            <p className="no-print text-sm text-muted-foreground">
              {data.tests.length} test{data.tests.length === 1 ? "" : "s"} · {student.student.name} · Roll {student.student.roll}
            </p>
            <PageSetup size="A4 portrait" margin="10mm" />
            <div className="print-sheet mx-auto max-w-[180mm] space-y-6">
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
                  </>
                )}
                <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
                  Class Test Marksheet
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.exam.sheetName} · {data.className}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-x-6 text-sm">
                  <p><span className="font-semibold">Routine:</span> {suffix || "All routines"}</p>
                  <p><span className="font-semibold">Section:</span> {houseId ? (options.sections.find((s) => s.id === houseId)?.label ?? "N/A") : "All"}</p>
                  <p><span className="font-semibold">Group:</span> {filters.group ? groupLabel(filters.group) : "All"}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <p><span className="text-muted-foreground">Name:</span> <span className="font-semibold">{student.student.name}</span></p>
                <p><span className="text-muted-foreground">Student ID:</span> {student.student.code}</p>
                <p><span className="text-muted-foreground">Roll:</span> {student.student.roll}</p>
                <p><span className="text-muted-foreground">Section:</span> {student.student.houseName}</p>
                <p><span className="text-muted-foreground">Group:</span> {groupLabel(student.student.group)}</p>
                <p><span className="text-muted-foreground">Class position:</span> {student.classPosition === 0 ? "—" : `${student.classPosition}`}</p>
                <p><span className="text-muted-foreground">Section position:</span> {student.sectionPosition === 0 ? "—" : `${student.sectionPosition}`}</p>
                <p><span className="text-muted-foreground">Total:</span> <span className="font-semibold">{formatAverage(student.total)}</span></p>
              </div>

              <table className="print-table w-full text-sm">
                <thead>
                  <tr>
                    <th className="w-8">Sl</th>
                    <th className="text-left">Subject</th>
                    <th className="w-14">Full</th>
                    {data.tests.map((test, index) => (
                      <th key={index} className="min-w-24">
                        {test.subjectName}
                        {test.testDate && (
                          <span className="block text-[9px] text-muted-foreground">
                            {test.testDate.toISOString().split("T")[0]}
                          </span>
                        )}
                      </th>
                    ))}
                    <th className="w-16 font-semibold">Avg</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((subject, index) => {
                    const subj = student.subjects.find((s) => s.subjectId === subject.subjectId);
                    return (
                      <tr key={subject.subjectId}>
                        <td className="text-center">{index + 1}</td>
                        <td className="text-left font-medium">{subject.name}</td>
                        <td className="text-center">{subj ? formatAverage(subj.fullMark) : "—"}</td>
                        {data.tests.map((test) => (
                          <td key={test.id} className="text-center">
                            {test.subjectId === subject.subjectId
                              ? testCell(subj?.tests.find((t) => t.testId === test.id))
                              : "—"}
                          </td>
                        ))}
                        <td className="font-semibold text-center">{subj ? formatAverage(subj.average) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <p className="mt-6 text-center text-xs">
                Marks are the average of the tests in the routine. Absent = A, not entered = —.
              </p>
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
