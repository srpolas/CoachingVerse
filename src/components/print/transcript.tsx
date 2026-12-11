import {
  boundOutcome,
  boundPairs,
  formatMark,
  groupLabel,
  ordinal,
} from "@/lib/result-reports";
import type { ExamResults, StudentResultRow, StudentSubjectCell } from "@/lib/results";
import { DocumentHeader } from "@/components/print/document-header";

export type TranscriptOrg = {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  eiin?: string | null;
  logoUrl?: string | null;
  headerUrl?: string | null;
  signatureUrl?: string | null;
  principalName?: string | null;
};

const SCALE: Array<[string, string, string]> = [
  ["80 – 100", "A+", "5.00"],
  ["70 – 79", "A", "4.00"],
  ["60 – 69", "A-", "3.50"],
  ["50 – 59", "B", "3.00"],
  ["40 – 49", "C", "2.00"],
  ["33 – 39", "D", "1.00"],
  ["0 – 32", "F", "0.00"],
];

const th = "border border-slate-400 px-2 py-1 text-center font-semibold";
const td = "border border-slate-400 px-2 py-1";

type Line = {
  name: string;
  fullMark: number;
  components: Array<number | null>;
  terms: Array<number | null>;
  total: string;
  highest: string | null;
  grade: string;
  gradePoint: string;
  combined?: boolean;
  fourth?: boolean;
};

function cellLine(cell: StudentSubjectCell, name: string, keys: string[]): Line {
  return {
    name,
    fullMark: cell.fullMark,
    components: keys.map(
      (key) => cell.components.find((component) => component.key === key)?.raw ?? null,
    ),
    terms: cell.terms.map((term) => term.totalMark),
    // The fourth subject adds only the marks above 40.
    total: cell.entered && !cell.absent ? formatMark(cell.totalMark) : "—",
    highest: cell.highest == null ? null : formatMark(cell.highest),
    grade: cell.entered ? cell.grade : "—",
    gradePoint: cell.entered ? cell.gradePoint.toFixed(2) : "—",
    fourth: cell.type === "FOURTH",
  };
}

/**
 * Lines of the marks table. A two-paper subject shows each paper and then
 * its combined result, which is the line that counts towards the GPA.
 */
function markLines(row: StudentResultRow, results: ExamResults, additional: boolean) {
  const pairs = boundPairs(results);
  const names = new Map(results.subjects.map((subject) => [subject.subjectId, subject.name]));
  const keys: string[] = [];
  for (const cell of row.cells) {
    for (const component of cell.components) {
      if (!keys.includes(component.key)) keys.push(component.key);
    }
  }
  const showComponents = results.terms.length === 0 && keys.length > 1;
  const lines: Line[] = [];
  const done = new Set<string>();
  for (const cell of row.cells) {
    const isAdditional = cell.type === "ADDITIONAL";
    if (isAdditional !== additional || done.has(cell.subjectId)) continue;
    const pair = pairs.find((candidate) => candidate.subjectIds.includes(cell.subjectId));
    const name = names.get(cell.subjectId) ?? cell.subjectId;
    if (pair) {
      for (const subjectId of pair.subjectIds) {
        const paper = row.cells.find((item) => item.subjectId === subjectId);
        done.add(subjectId);
        if (paper) lines.push(cellLine(paper, names.get(subjectId) ?? subjectId, keys));
      }
      const outcome = boundOutcome(row, pair);
      if (outcome) {
        lines.push({
          name: `${pair.label} — combined`,
          fullMark: outcome.fullMark,
          components: [],
          terms: [],
          total: formatMark(outcome.totalMark),
          highest: null,
          grade: outcome.grade ?? "F",
          gradePoint: outcome.gradePoint.toFixed(2),
          combined: true,
        });
      }
    } else {
      done.add(cell.subjectId);
      lines.push(cellLine(cell, name, keys));
    }
  }
  return { lines, keys: showComponents ? keys : [] };
}

function MarkTable({ lines, keys, results }: { lines: Line[]; keys: string[]; results: ExamResults }) {
  if (lines.length === 0) return null;
  return (
    <table className="mt-4 w-full border-collapse text-[11px]">
      <thead>
        <tr className="bg-slate-100">
          <th className={`${th} text-left`}>Name of subject</th>
          <th className={th}>Full marks</th>
          {results.terms.length > 1
            ? results.terms.map((term) => (
                <th key={term.examId} className={th}>
                  {term.examName}
                  <span className="block font-normal">({term.weight}%)</span>
                </th>
              ))
            : null}
          {keys.map((key) => (
            <th key={key} className={th}>
              {key}
            </th>
          ))}
          <th className={th}>Total marks</th>
          <th className={th}>Highest in class</th>
          <th className={th}>Letter grade</th>
          <th className={th}>GPA</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.name} className={line.combined ? "bg-slate-50 font-semibold" : undefined}>
            <td className={`${td} text-left`}>
              {line.name}
              {line.fourth ? " (4th)" : ""}
            </td>
            <td className={td}>{formatMark(line.fullMark)}</td>
            {line.terms.length > 1
              ? line.terms.map((value, index) => (
                  <td key={index} className={td}>
                    {value == null ? "—" : formatMark(value)}
                  </td>
                ))
              : null}
            {keys.map((key, index) => (
              <td key={key} className={td}>
                {line.components[index] == null ? "—" : formatMark(line.components[index] as number)}
              </td>
            ))}
            <td className={`${td} font-medium`}>{line.total}</td>
            <td className={td}>{line.highest ?? "—"}</td>
            <td className={td}>{line.grade}</td>
            <td className={td}>{line.gradePoint}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The printable marksheet of one student: heading, student card with photo
 * and QR code, marks with component detail, totals, positions and
 * signatures.
 */
export function Transcript({
  results,
  row,
  org,
  qrUrl,
  note,
}: {
  results: ExamResults;
  row: StudentResultRow;
  org: TranscriptOrg;
  qrUrl?: string | null;
  /** Line printed under the position cards, e.g. when the result was published. */
  note?: string | null;
}) {
  const main = markLines(row, results, false);
  const additional = markLines(row, results, true);
  const session = row.session || String(new Date().getFullYear());
  const resultLabel = !row.attended ? "ABSENT" : row.status;
  const positionLabel = (position: number) => (position ? ordinal(position) : "—");

  return (
    <div className="print-sheet mx-auto w-full max-w-[210mm] rounded-2xl border-[3px] border-double border-slate-800 p-6 print:min-h-[287mm] print:rounded-none print:border-slate-900 sm:p-8">
      <DocumentHeader
        name={org.name}
        address={org.address}
        phone={org.phone}
        email={org.email}
        eiin={org.eiin}
        logoUrl={org.logoUrl}
        headerUrl={org.headerUrl}
        title="Academic Transcript"
        subtitle={
          results.exam.isCombined
            ? `${results.exam.sheetName} (combined result of ${results.terms
                .map((term) => `${term.examName} [${term.weight}%]`)
                .join(" & ")})`
            : results.exam.sheetName
        }
      />

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="grid min-w-[60%] flex-1 grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-3">
          {[
            ["Student ID", row.code],
            ["Name", row.name],
            ["Class", results.exam.className],
            ["Roll No", String(row.roll)],
            ["Section", row.houseName],
            ["Group", groupLabel(row.group)],
            ["Session", session],
          ].map(([label, value]) => (
            <p key={label}>
              <span className="text-slate-500">{label}:</span>{" "}
              <span className="font-medium">{value}</span>
            </p>
          ))}
        </div>
        <div className="flex items-start gap-3">
          {row.photoUrl ? (
            <img
              src={row.photoUrl}
              alt={row.name}
              className="h-24 w-20 rounded border border-slate-400 object-cover"
            />
          ) : (
            <div className="flex h-24 w-20 items-center justify-center rounded border border-dashed border-slate-400 text-[10px] text-slate-400">
              PHOTO
            </div>
          )}
          {qrUrl ? <img src={qrUrl} alt="Verify this result" className="h-24 w-24" /> : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-semibold">Grading scale:</span>
        {SCALE.map(([range, grade, point]) => (
          <span key={grade} className="rounded border border-slate-300 px-1.5 py-0.5">
            {range} = {grade} ({point})
          </span>
        ))}
      </div>

      <MarkTable lines={main.lines} keys={main.keys} results={results} />
      {additional.lines.length > 0 ? (
        <>
          <p className="mt-4 text-xs font-semibold">Additional subjects (not counted in the GPA)</p>
          <MarkTable lines={additional.lines} keys={additional.keys} results={results} />
        </>
      ) : null}

      <table className="mt-2 w-full border-collapse text-[11px]">
        <tbody>
          <tr className="bg-slate-100 font-semibold">
            <td className={`${td} text-left`}>Obtained marks &amp; GPA</td>
            <td className={td}>{formatMark(row.totalMarks)}</td>
            <td className={td}>{row.letterGrade}</td>
            <td className={`${td} font-semibold`}>{row.gpa.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
        <div className="rounded-lg border border-slate-400 p-2">
          <p className="text-slate-500">
            Merit position in {row.group === "COMMON" ? "class" : "group"}
          </p>
          <p className="text-base font-semibold">
            {positionLabel(row.positionInGroup)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-400 p-2">
          <p className="text-slate-500">Merit position in section</p>
          <p className="text-base font-semibold">{positionLabel(row.positionInSection)}</p>
        </div>
        <div className="rounded-lg border border-slate-400 p-2">
          <p className="text-slate-500">Result</p>
          <p
            className={`text-base font-semibold ${
              resultLabel === "PASS" ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {resultLabel}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[10px] text-slate-500">
        N.B. A fourth subject is not counted in the GPA divisor; its marks above 40 and
        grade points above 2.00 are added. Two-paper subjects are graded on their combined
        marks and count once.
        {note ? ` ${note}` : ""}
      </p>

      <div className="mt-10 flex justify-between text-xs">
        <p className="w-32 border-t border-slate-500 pt-1">Guardian</p>
        <p className="w-32 border-t border-slate-500 pt-1">Class teacher</p>
        <p className="w-32 border-t border-slate-500 pt-1 text-center">
          {org.signatureUrl ? (
            <img
              src={org.signatureUrl}
              alt=""
              className="mx-auto -mt-6 h-10 object-contain"
            />
          ) : null}
          {org.principalName ?? "Principal"}
        </p>
      </div>
    </div>
  );
}
