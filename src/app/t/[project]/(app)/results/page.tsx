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
  boundOutcome,
  boundPairs,
  formatMark,
  groupLabel,
  ordinal,
  tabulationSheet,
  type BoundPair,
} from "@/lib/result-reports";
import type { ExamResults, StudentSubjectCell } from "@/lib/results";

export const metadata = { title: "Tabulation sheet" };

const th = "print-table text-[10px] font-semibold sm:text-[11px]";
const td = "print-table text-[10px] sm:text-[11px]";

type Column =
  | { kind: "subject"; subjectId: string; name: string; fullMark: number }
  | { kind: "combined"; pair: BoundPair };

function columnsOf(results: ExamResults): Column[] {
  const pairs = boundPairs(results);
  const columns: Column[] = [];
  for (const subject of results.subjects) {
    columns.push({
      kind: "subject",
      subjectId: subject.subjectId,
      name: subject.name,
      fullMark: subject.fullMark,
    });
    const pair = pairs.find((candidate) => candidate.secondId === subject.subjectId);
    if (pair) columns.push({ kind: "combined", pair });
  }
  return columns;
}

/** One subject cell; with details the component marks are listed above the total. */
function SubjectCell({
  cell,
  details,
}: {
  cell: StudentSubjectCell | undefined;
  details: boolean;
}) {
  if (!cell || !cell.entered) {
    return <span className="text-slate-400">—</span>;
  }
  if (cell.absent) {
    return <span className="font-medium text-rose-700">Absent</span>;
  }
  const lines: React.ReactNode[] = [];
  if (details) {
    if (cell.terms.length > 1) {
      for (const term of cell.terms) {
        lines.push(
          <span key={term.examId} className="block whitespace-nowrap text-slate-600">
            {term.examName}: {term.totalMark == null ? "—" : formatMark(term.totalMark)}
          </span>,
        );
      }
    } else {
      for (const component of cell.components) {
        if (component.raw == null) continue;
        // A component below its own pass mark is what fails an "each component" subject.
        const failed =
          component.raw < component.passMark && component.passMark > 0;
        lines.push(
          <span
            key={component.key}
            className={`block whitespace-nowrap ${failed ? "text-rose-700" : "text-slate-600"}`}
          >
            {component.key} {formatMark(component.raw)}
            {component.converted != null && component.converted !== component.raw
              ? ` = ${formatMark(component.converted)}`
              : ""}
          </span>,
        );
      }
    }
  }
  return (
    <>
      {lines}
      <span className="block font-medium whitespace-nowrap">
        {formatMark(cell.totalMark)}
        {cell.type === "FOURTH" ? " *" : cell.type === "ADDITIONAL" ? " ^" : ""}
      </span>
      <span className={`block ${cell.grade === "F" ? "text-rose-700" : "text-slate-500"}`}>
        {cell.grade}
      </span>
    </>
  );
}

export default async function ResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    examId?: string;
    houseId?: string;
    group?: string;
    details?: string;
  }>;
}) {
  const slug = (await params).project;
  const query = {
    classId: "",
    houseId: "",
    group: "",
    details: "1",
    ...(await searchParams),
  };
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  // A class without an exam opens on its newest exam.
  const examId =
    query.examId ||
    options.exams.find((exam) => exam.classId === query.classId)?.id ||
    "";
  const [results, org] = await Promise.all([
    loadReport(project.id, { examId, houseId: query.houseId, group: query.group }),
    reportOrg(project.id),
  ]);
  const withDetails = query.details !== "0";
  const classId =
    query.classId || options.exams.find((exam) => exam.id === examId)?.classId || "";

  return (
    <div className="space-y-6">
      <PageSetup size="A4 landscape" margin="10mm" />
      <div className="no-print space-y-4">
        <PageHeader
          title="Results & tabulation"
          description="One grading engine: components, two-paper subjects, 4th-subject bonus and merit ranking."
          actions={results ? <PrintButton label="Print tabulation" /> : undefined}
        />
        <ReportTabs
          active="tabulation"
          query={{ examId, houseId: query.houseId, group: query.group }}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId: query.houseId, group: query.group }}
          extra={{ details: withDetails ? "1" : "0" }}
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Report type
            <Select name="details" defaultValue={withDetails ? "1" : "0"} className="w-44">
              <option value="1">With marks details</option>
              <option value="0">Without marks details</option>
            </Select>
          </label>
        </ReportFilters>
      </div>

      {!results ? (
        <EmptyState
          title="Choose an exam"
          description="Pick a class and an exam to see the tabulation sheet."
        />
      ) : (
        <>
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
                  title="Tabulation Sheet"
                  subtitle={`${results.exam.className} · ${results.exam.sheetName}`}
                />
              </div>
              <div className="no-print pt-1">
                <ExportButtons
                  sheet={tabulationSheet(results, withDetails)}
                  fileName={`Tabulation ${results.exam.className} ${results.exam.sheetName}`}
                  landscape
                />
              </div>
            </div>
            <p className="mt-3 flex flex-wrap gap-x-6 text-xs text-slate-600 print:mt-0 print:text-center">
              <span>
                <strong>Class:</strong> {results.exam.className}
              </span>
              <span>
                <strong>Exam:</strong> {results.exam.sheetName}
              </span>
              <span>
                <strong>Section:</strong>{" "}
                {query.houseId
                  ? (options.sections.find((section) => section.id === query.houseId)?.label ??
                    "All sections")
                  : "All sections"}
              </span>
              <span>
                <strong>Group:</strong> {query.group ? groupLabel(query.group) : "All groups"}
              </span>
              <span>
                <strong>Attended:</strong> {results.attendedCount} of {results.rows.length}
              </span>
              <span>
                <strong>Report type:</strong>{" "}
                {withDetails ? "With marks details" : "Without marks details"}
              </span>
              {results.exam.isCombined ? (
                <span>
                  <strong>Combined result of:</strong>{" "}
                  {results.terms
                    .map((term) => `${term.examName} [${term.weight}%]`)
                    .join(" & ")}
                </span>
              ) : null}
            </p>

            <TabulationTable results={results} details={withDetails} />
            <p className="mt-3 text-[11px] text-slate-600">
              * Fourth subject: marks above 40 and grade points above 2.00 are added; it is
              not counted in the GPA divisor. ^ Additional subject: not counted.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function TabulationTable({
  results,
  details,
}: {
  results: ExamResults;
  details: boolean;
}) {
  const columns = columnsOf(results);
  const pending = results.rows.length - results.rows.filter((row) => !row.incomplete).length;

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="print-table w-full border-collapse text-center">
        <thead>
          <tr>
            <th className={`${th} text-left`} rowSpan={2}>
              Student ID
            </th>
            <th className={`${th} text-left`} rowSpan={2}>
              Student Name
            </th>
            {columns.map((column) => (
              <th key={column.kind === "subject" ? column.subjectId : column.pair.key} className={th}>
                {column.kind === "subject" ? column.name : `Combined: ${column.pair.label}`}
              </th>
            ))}
            <th className={th} rowSpan={2}>
              Total Mark
            </th>
            <th className={th} rowSpan={2}>
              GPA
            </th>
            <th className={th} rowSpan={2}>
              Result
            </th>
            <th className={th} rowSpan={2}>
              Position
            </th>
          </tr>
          <tr>
            {columns.map((column) => (
              <th
                key={
                  column.kind === "subject" ? `${column.subjectId}-full` : column.pair.key
                }
                className={`${th} font-normal`}
              >
                {column.kind === "subject" ? `Full ${formatMark(column.fullMark)}` : "Both papers"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {results.rows.length === 0 ? (
            <tr>
              <td className={td} colSpan={columns.length + 5}>
                No students in this selection.
              </td>
            </tr>
          ) : (
            results.rows.map((row) => (
              <tr key={row.id} className={row.incomplete ? "bg-amber-50/40" : undefined}>
                <td className={`${td} text-left`}>
                  {row.code}
                  <span className="block text-slate-500">{row.houseName}</span>
                </td>
                <td className={`${td} whitespace-nowrap text-left`}>
                  <Link
                    href={`/results/${row.id}?examId=${results.exam.id}`}
                    className="font-medium text-slate-900 hover:underline"
                  >
                    {row.name}
                  </Link>
                  <span className="block text-slate-500">(Roll {row.roll})</span>
                </td>
                {columns.map((column) =>
                  column.kind === "subject" ? (
                    <td key={column.subjectId} className={td}>
                      <SubjectCell
                        cell={row.cells.find((cell) => cell.subjectId === column.subjectId)}
                        details={details}
                      />
                    </td>
                  ) : (
                    <td key={column.pair.key} className={`${td} bg-slate-50`}>
                      {(() => {
                        const outcome = boundOutcome(row, column.pair);
                        return outcome ? (
                          <>
                            <span className="block font-medium whitespace-nowrap">
                              {formatMark(outcome.totalMark)}
                            </span>
                            <span
                              className={`block ${outcome.passed ? "text-slate-500" : "text-rose-700"}`}
                            >
                              {outcome.grade} ({outcome.gradePoint.toFixed(2)})
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        );
                      })()}
                    </td>
                  ),
                )}
                <td className={`${td} font-semibold`}>{formatMark(row.totalMarks)}</td>
                <td className={`${td} font-semibold`}>{row.gpa.toFixed(2)}</td>
                <td className={td}>
                  <span
                    className={
                      !row.attended
                        ? "text-slate-500"
                        : row.status === "PASS"
                          ? "text-emerald-700"
                          : "text-rose-700"
                    }
                  >
                    {!row.attended ? "Absent" : row.status}
                  </span>
                </td>
                <td className={td}>
                  {row.position ? ordinal(row.position) : <span className="text-slate-400">—</span>}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {pending > 0 ? (
        <p className="mt-2 text-xs text-amber-700">
          {pending} result{pending === 1 ? "" : "s"} still waiting for marks (shaded); these
          are not ranked.
        </p>
      ) : null}
    </div>
  );
}
