import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { DocumentHeader } from "@/components/print/document-header";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Select } from "@/components/ui/input";
import { ExportButtons } from "@/components/export-buttons";
import { ReportFilters } from "@/components/results/report-filters";
import { ReportTabs } from "@/components/results/report-tabs";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { loadReport, reportOptions, reportOrg } from "@/lib/report-data";
import {
  GRADE_ORDER,
  failReport,
  failReportSheet,
  formatMark,
  ordinal,
  subjectGrades,
  subjectGradesSheet,
  topStudents,
  topStudentsSheet,
  type Grade,
} from "@/lib/result-reports";

export const metadata = { title: "Exam reports" };

type Report = "top" | "grades" | "fail";

const th = "print-table text-[11px] font-semibold";
const td = "print-table text-[11px]";

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-[120px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-center">
      <p className={`text-lg font-semibold ${tone ?? "text-slate-900"}`}>{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    examId?: string;
    report?: string;
    by?: string;
    top?: string;
    grade?: string;
    failType?: string;
  }>;
}) {
  const slug = (await params).project;
  const query = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const examId =
    query.examId ||
    options.exams.find((exam) => exam.classId === query.classId)?.id ||
    "";
  const [results, org] = await Promise.all([
    loadReport(project.id, { examId }),
    reportOrg(project.id),
  ]);
  const report: Report =
    query.report === "grades" || query.report === "fail" ? query.report : "top";
  const by = query.by === "section" ? "section" : "group";
  const topN = Math.max(1, Math.min(100, Number(query.top) || 3));
  const grade: Grade | "all" = GRADE_ORDER.includes(query.grade as Grade)
    ? (query.grade as Grade)
    : "all";
  const failType = query.failType === "bySubject" ? "bySubject" : "byCount";
  const classId =
    query.classId || options.exams.find((exam) => exam.id === examId)?.classId || "";

  const top = results && report === "top" ? topStudents(results, by, topN) : null;
  const grades = results && report === "grades" ? subjectGrades(results, grade) : null;
  const fail = results && report === "fail" ? failReport(results, failType) : null;
  // Only the chosen report has data.
  const active = !results ? null : report === "top" ? top : report === "grades" ? grades : fail;

  const sheet = (() => {
    if (!results) return null;
    if (report === "top") return topStudentsSheet(results, by, topN);
    if (report === "grades") return subjectGradesSheet(results, grade);
    return failReportSheet(results, failType);
  })();

  const title =
    report === "top"
      ? "Top Students Result"
      : report === "grades"
        ? "Subject Wise Grade Report"
        : "Exam Fail Report";

  return (
    <div className="space-y-6">
      <PageSetup size="A4 portrait" margin="12mm" />
      <div className="no-print space-y-4">
        <PageHeader
          title="Exam reports"
          description="Top students, subject-wise grades and the fail report."
          actions={results ? <PrintButton /> : undefined}
        />
        <ReportTabs
          active="reports"
          query={{ examId, houseId: "", group: "" }}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId: "", group: "" }}
          showSection={false}
          showGroup={false}
          extra={report === "top" ? {} : report === "grades" ? { by: "", top: String(topN) } : { by: "", top: String(topN), grade: "all" }}
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Report
            <Select name="report" defaultValue={report} className="w-48">
              <option value="top">Top students</option>
              <option value="grades">Subject-wise grades</option>
              <option value="fail">Fail report</option>
            </Select>
          </label>
          {report === "top" ? (
            <>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Rank by
                <Select name="by" defaultValue={by} className="w-40">
                  <option value="group">Group wise</option>
                  <option value="section">Section wise</option>
                </Select>
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Top
                <Select name="top" defaultValue={String(topN)} className="w-24">
                  {[3, 5, 10, 20].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </label>
            </>
          ) : null}
          {report === "grades" ? (
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Grade
              <Select name="grade" defaultValue={grade} className="w-32">
                <option value="all">All</option>
                {GRADE_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          {report === "fail" ? (
            <label className="space-y-1 text-xs font-medium text-muted-foreground">
              Type
              <Select name="failType" defaultValue={failType} className="w-48">
                <option value="byCount">Failed in subjects</option>
                <option value="bySubject">Subject wise failed</option>
              </Select>
            </label>
          ) : null}
        </ReportFilters>
      </div>

      {!results || !active ? (
        <EmptyState
          title="Choose an exam"
          description="Pick a class and an exam to run the reports."
        />
      ) : (
        <div className="print-sheet rounded-2xl border border-border bg-white p-4 print:border-0 print:p-0 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <DocumentHeader
                name={org.name || project.name}
                address={org.address}
                phone={org.phone}
                email={org.email}
                eiin={org.eiin}
                logoUrl={org.logoUrl}
                headerUrl={org.headerUrl}
                title={title}
                subtitle={`${results.exam.className} · ${results.exam.sheetName}`}
              />
            </div>
            <div className="no-print pt-1">
              <ExportButtons
                sheet={sheet!}
                fileName={`${title} ${results.exam.className} ${results.exam.sheetName}`}
              />
            </div>
          </div>

          {report === "top" && top ? (
            <TopReport top={top} examId={results.exam.id} topN={topN} />
          ) : null}
          {report === "grades" && grades ? (
            <table className="print-table mt-4 w-full border-collapse">
              <thead>
                <tr>
                  {["Sl", "Subject name", "Rolls", "Total", "Grade"].map((heading) => (
                    <th key={heading} className={th}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grades.length === 0 ? (
                  <tr>
                    <td className={td} colSpan={5}>
                      No student has this grade.
                    </td>
                  </tr>
                ) : (
                  grades.map((row, index) => (
                    <tr key={row.subjectId}>
                      <td className={td}>{index + 1}</td>
                      <td className={`${td} text-left font-medium`}>{row.name}</td>
                      <td className={`${td} text-left`}>
                        {row.students.map((student) => student.roll).join(", ")}
                      </td>
                      <td className={td}>{row.students.length}</td>
                      <td className={`${td} font-semibold`}>{row.grade}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : null}
          {report === "fail" && fail ? (
            <FailReport fail={fail} failType={failType} />
          ) : null}

          <div className="mt-12 flex justify-end text-xs">
            <div className="w-48 text-center">
              {org.signatureUrl ? (
                <img src={org.signatureUrl} alt="" className="mx-auto h-12 object-contain" />
              ) : null}
              <p className="border-t border-slate-500 pt-1">{org.principalName ?? "Principal"}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TopReport({
  top,
  examId,
  topN,
}: {
  top: NonNullable<ReturnType<typeof topStudents>>;
  examId: string;
  topN: number;
}) {
  const labels: Array<[string, (s: (typeof top.summaries)[number]) => string]> = [
    ["Total examinees", (summary) => String(summary.total)],
    ["Present examinees", (summary) => String(summary.attended)],
    ["Absent examinees", (summary) => String(summary.total - summary.attended)],
    ["Passed", (summary) => String(summary.passed)],
    ["Failed", (summary) => String(summary.failed)],
    ...GRADE_ORDER.map((value): [string, (s: (typeof top.summaries)[number]) => string] => [
      value,
      (summary) => String(summary.gradeCounts[value]),
    ]),
    ["Pass percent", (summary) => `${summary.passPct}%`],
  ];
  return (
    <>
      <table className="print-table mt-4 w-full border-collapse text-center">
        <thead>
          <tr>
            <th className={`${th} text-left`}>Summary</th>
            {top.summaries.map((summary) => (
              <th key={summary.key} className={th}>
                {summary.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map(([label, value]) => (
            <tr key={label}>
              <td className={`${td} text-left font-medium`}>{label}</td>
              {top.summaries.map((summary) => (
                <td key={summary.key} className={td}>
                  {value(summary)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {top.groups.map((group) => (
        <div key={group.key} className="mt-6 avoid-break">
          <p className="text-center text-sm font-semibold">
            {group.label} — top {group.rows.length || topN}
          </p>
          <table className="print-table mt-2 w-full border-collapse text-center">
            <thead>
              <tr>
                {["SL", "Name", "Student ID", "Class roll", "Total mark", "GPA", "Position"].map(
                  (heading) => (
                    <th key={heading} className={th}>
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {group.rows.length === 0 ? (
                <tr>
                  <td className={td} colSpan={7}>
                    No complete results yet.
                  </td>
                </tr>
              ) : (
                group.rows.map((row, index) => (
                  <tr key={row.id}>
                    <td className={td}>{index + 1}</td>
                    <td className={`${td} text-left`}>
                      <Link
                        href={`/results/${row.id}?examId=${examId}`}
                        className="text-slate-900 hover:underline"
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className={td}>{row.code}</td>
                    <td className={td}>{row.roll}</td>
                    <td className={`${td} font-medium`}>{formatMark(row.totalMarks)}</td>
                    <td className={`${td} font-semibold`}>{row.gpa.toFixed(2)}</td>
                    <td className={td}>{ordinal(row.position)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

function FailReport({
  fail,
  failType,
}: {
  fail: NonNullable<ReturnType<typeof failReport>>;
  failType: "byCount" | "bySubject";
}) {
  const { overview } = fail;
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <Stat label="Students in class" value={String(overview.total)} />
        <Stat label="Attended" value={String(overview.attended)} />
        <Stat label="Failed" value={String(overview.failed)} tone="text-rose-700" />
        <Stat label="Passed" value={String(overview.passed)} tone="text-emerald-700" />
      </div>

      {failType === "byCount"
        ? fail.byCount.map((group) => (
            <div key={group.subjectCount} className="mt-6 avoid-break">
              <p className="text-center text-sm font-semibold">
                Failed in {group.subjectCount} subject{group.subjectCount === 1 ? "" : "s"} —{" "}
                {group.rows.length} student{group.rows.length === 1 ? "" : "s"}
              </p>
              <table className="print-table mt-2 w-full border-collapse">
                <thead>
                  <tr>
                    {["Roll", "Student ID", "Student name", "Section", "Failed subject(s)"].map(
                      (heading) => (
                        <th key={heading} className={th}>
                          {heading}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row) => (
                    <tr key={row.id}>
                      <td className={td}>{row.roll}</td>
                      <td className={td}>{row.code}</td>
                      <td className={`${td} text-left`}>{row.name}</td>
                      <td className={td}>{row.houseName}</td>
                      <td className={`${td} text-left`}>{row.failedSubjects.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        : fail.bySubject.map((subject) => (
            <div key={subject.subjectId} className="mt-6 avoid-break">
              <p className="text-center text-sm font-semibold">
                {subject.name} — {subject.rows.length} failed
              </p>
              <table className="print-table mt-2 w-full border-collapse">
                <thead>
                  <tr>
                    {["Roll", "Student ID", "Student name", "Section"].map((heading) => (
                      <th key={heading} className={th}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {subject.rows.map((row) => (
                    <tr key={row.id}>
                      <td className={td}>{row.roll}</td>
                      <td className={td}>{row.code}</td>
                      <td className={`${td} text-left`}>{row.name}</td>
                      <td className={td}>{row.houseName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      {fail.byCount.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-600">
          Every student who sat the exam passed.
        </p>
      ) : null}
    </>
  );
}
