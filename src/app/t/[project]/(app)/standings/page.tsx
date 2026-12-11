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
  formatMark,
  groupLabel,
  ordinal,
  standingRows,
  standingCells,
  standingsSheet,
  type StandingType,
} from "@/lib/result-reports";

export const metadata = { title: "Standings" };

const LABELS: Record<StandingType, string> = {
  position: "Position wise",
  roll: "Roll wise",
  glance: "At a glance",
};

const th = "print-table text-[10px] font-semibold";
const td = "print-table text-[10px]";

function Stat({ label, value, tone = "text-slate-900" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-[110px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-center">
      <p className={`text-lg font-semibold ${tone}`}>{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

export default async function StandingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{
    classId?: string;
    examId?: string;
    houseId?: string;
    group?: string;
    order?: string;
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
    loadReport(project.id, { examId, houseId: query.houseId, group: query.group }),
    reportOrg(project.id),
  ]);
  const type: StandingType =
    query.order === "roll" || query.order === "glance" ? query.order : "position";
  const classId =
    query.classId || options.exams.find((exam) => exam.id === examId)?.classId || "";

  const complete = (results?.rows ?? []).filter((row) => !row.incomplete);
  const attended = complete.filter((row) => row.attended);
  const passed = attended.filter((row) => row.status === "PASS");
  const notAttended = complete.length - attended.length;
  const pending = (results?.rows.length ?? 0) - complete.length;
  const passPct =
    attended.length > 0 ? Math.round((passed.length * 10000) / attended.length) / 100 : 0;

  return (
    <div className="space-y-6">
      <PageSetup size="A4 portrait" margin="12mm" />
      <div className="no-print space-y-4">
        <PageHeader
          title="Standings"
          description="Merit positions, grades and pass counts of one exam."
          actions={results ? <PrintButton /> : undefined}
        />
        <ReportTabs
          active="standings"
          query={{ examId, houseId: query.houseId ?? "", group: query.group ?? "" }}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId: query.houseId ?? "", group: query.group ?? "" }}
          extra={{ order: type }}
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Report type
            <Select name="order" defaultValue={type} className="w-40">
              <option value="position">Position wise</option>
              <option value="roll">Roll wise</option>
              <option value="glance">At a glance</option>
            </Select>
          </label>
        </ReportFilters>
      </div>

      {!results ? (
        <EmptyState
          title="Choose an exam"
          description="Pick a class and an exam to see the standings."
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
                title="Standings"
                subtitle={`${results.exam.className} · ${results.exam.sheetName} · ${LABELS[type]}`}
              />
            </div>
            <div className="no-print pt-1">
              <ExportButtons
                sheet={standingsSheet(results, type)}
                fileName={`Standings ${results.exam.className} ${results.exam.sheetName}`}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Stat label="Students" value={String(complete.length)} />
            <Stat label="Attended" value={String(attended.length)} />
            <Stat label="Passed" value={String(passed.length)} tone="text-emerald-700" />
            <Stat
              label="Failed"
              value={String(attended.length - passed.length)}
              tone="text-rose-700"
            />
            {notAttended > 0 ? <Stat label="Not attended" value={String(notAttended)} /> : null}
            <Stat label="Pass percent" value={`${passPct}%`} />
          </div>

          {type === "glance" ? (
            <GradeDistribution rows={complete} />
          ) : null}

          <table className="print-table mt-4 w-full border-collapse text-center">
            <thead>
              <tr>
                {[
                  "Merit position",
                  "Roll",
                  "Student code",
                  "Student name",
                  "Section",
                  "Group",
                  "Total mark",
                  "Grade",
                  "GPA",
                  "Status",
                  "Obtained %",
                  "Failed",
                ].map((heading) => (
                  <th key={heading} className={th}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {standingRows(results, type === "glance" ? "roll" : type).map((row) => {
                const cells = standingCells(row);
                return (
                  <tr key={row.id} className={row.incomplete ? "bg-amber-50/40" : undefined}>
                    <td className={`${td} font-medium`}>{cells[0]}</td>
                    <td className={td}>{row.roll}</td>
                    <td className={td}>
                      <Link
                        href={`/results/${row.id}?examId=${results.exam.id}`}
                        className="text-slate-900 hover:underline"
                      >
                        {row.code}
                      </Link>
                    </td>
                    <td className={`${td} text-left`}>{row.name}</td>
                    <td className={td}>{row.houseName}</td>
                    <td className={td}>{groupLabel(row.group)}</td>
                    <td className={`${td} font-medium`}>{formatMark(row.totalMarks)}</td>
                    <td className={`${td} font-semibold`}>{row.letterGrade}</td>
                    <td className={`${td} font-semibold`}>{row.gpa.toFixed(2)}</td>
                    <td
                      className={`${td} ${
                        !row.attended
                          ? "text-slate-500"
                          : row.status === "PASS"
                            ? "text-emerald-700"
                            : "text-rose-700"
                      }`}
                    >
                      {!row.attended ? "N/A" : row.status}
                    </td>
                    <td className={td}>
                      {row.obtainedPct}%{" "}
                      <span className="text-slate-500">
                        ({formatMark(row.totalMarks)} / {formatMark(row.totalExamMarks)})
                      </span>
                    </td>
                    <td className={td}>
                      {row.failedCount > 0 ? (
                        <span title={row.failedSubjects.join(", ")}>{row.failedCount}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pending > 0 ? (
            <p className="mt-2 text-xs text-amber-700">
              {pending} result{pending === 1 ? "" : "s"} still waiting for marks (shaded);
              these are not ranked.
            </p>
          ) : null}

          <div className="mt-12 flex justify-end text-xs">
            <div className="w-48 text-center">
              {org.signatureUrl ? (
                <img src={org.signatureUrl} alt="" className="mx-auto h-12 object-contain" />
              ) : null}
              <p className="border-t border-slate-500 pt-1">
                {org.principalName ?? "Principal"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** How many students earned each grade, with the rolls behind the count. */
function GradeDistribution({ rows }: { rows: ReturnType<typeof standingRows> }) {
  const attended = rows.filter((row) => row.attended);
  const distribution = GRADE_ORDER.map((grade) => {
    const members = attended
      .filter((row) => row.letterGrade === grade)
      .sort((a, b) => a.roll - b.roll);
    return {
      grade,
      count: members.length,
      pct: attended.length > 0 ? Math.round((members.length * 10000) / attended.length) / 100 : 0,
      rolls: members.map((row) => row.roll).join(", "),
    };
  });

  return (
    <table className="print-table mb-4 w-full border-collapse text-center">
      <thead>
        <tr>
          <th className={`${th} text-left`}>Grade</th>
          <th className={th}>Students</th>
          <th className={th}>Percent</th>
          <th className={`${th} text-left`}>Rolls</th>
        </tr>
      </thead>
      <tbody>
        {distribution.map((row) => (
          <tr key={row.grade}>
            <td className={`${td} text-left font-semibold`}>{row.grade}</td>
            <td className={td}>{row.count}</td>
            <td className={td}>{row.pct}%</td>
            <td className={`${td} text-left`}>{row.rolls || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
