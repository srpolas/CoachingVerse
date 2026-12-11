import type { CSSProperties } from "react";
import { pagesOf } from "@/lib/exam-sheets";

export type SheetOrg = {
  name: string;
  address?: string | null;
  logoUrl?: string | null;
  /** A letterhead image; replaces the name and address when set. */
  headerUrl?: string | null;
};

type HeaderProps = {
  org: SheetOrg;
  phone?: string | null;
  email?: string | null;
};

/** Institution heading: the letterhead, or the name, address and contact line. */
export function SheetLetterhead({ org, phone, email }: HeaderProps) {
  const contact = [
    phone ? `Phone: ${phone}` : null,
    email,
  ].filter(Boolean);
  return (
    <div className="text-center">
      {org.headerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.headerUrl} alt={org.name} className="mx-auto max-h-28 w-auto" />
      ) : (
        <>
          {org.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logoUrl} alt="" className="mx-auto mb-1 h-14 w-14 object-contain" />
          ) : null}
          <p className="text-lg font-bold uppercase leading-tight">{org.name}</p>
          {org.address ? <p className="text-xs">{org.address}</p> : null}
          {contact.length > 0 ? <p className="text-xs">{contact.join(" · ")}</p> : null}
        </>
      )}
    </div>
  );
}

/**
 * Examinee attendance sheet, one landscape page: a signature column for
 * every subject, then a row to count who was present.
 */
export function AttendanceSheet({
  header,
  title,
  lines,
  columns,
  rows,
  invigilatorSign,
}: {
  header: HeaderProps;
  title: string;
  lines: Array<{ label: string; value: string }>;
  columns: Array<{ label: string; date?: string | null }>;
  rows: Array<{ name: string; roll: number }>;
  /** Adds the invigilator signature row under the totals. */
  invigilatorSign: boolean;
}) {
  return (
    <div className="print-sheet">
      <div className="border-b-2 border-slate-800 pb-3">
        <SheetLetterhead {...header} />
        <p className="mt-2 text-center">
          <span className="inline-block rounded-full bg-slate-800 px-5 py-1 text-sm font-bold uppercase tracking-widest text-white">
            {title}
          </span>
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-x-8 text-sm">
          {lines.map((line) => (
            <p key={line.label}>
              <span className="font-semibold">{line.label}:</span> {line.value}
            </p>
          ))}
        </div>
      </div>

      <table className="print-table mt-4 w-full text-sm">
        <thead>
          <tr>
            <th className="w-10">Sl</th>
            <th className="text-left">Student Name</th>
            <th className="w-14">Roll</th>
            {columns.map((column, index) => (
              <th key={`${column.label}-${index}`} className="min-w-24">
                {column.label}
                {column.date ? (
                  <span className="block font-normal">{column.date}</span>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.roll}-${index}`}>
              <td>{index + 1}</td>
              <td className="text-left">{row.name}</td>
              <td>{row.roll}</td>
              {columns.map((column, columnIndex) => (
                <td key={`${column.label}-${columnIndex}`} className="h-9" />
              ))}
            </tr>
          ))}
        </tbody>
        <tbody>
          <tr>
            <td colSpan={3} className="bg-slate-100 text-center font-semibold">
              Total Present Student
            </td>
            {columns.map((column, index) => (
              <td key={`${column.label}-${index}`} className="h-9" />
            ))}
          </tr>
          {invigilatorSign ? (
            <tr>
              <td colSpan={3} className="bg-slate-100 text-center font-semibold">
                Invigilator Signature
              </td>
              {columns.map((column, index) => (
                <td key={`${column.label}-${index}`} className="h-14" />
              ))}
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

const MARK_ROWS_PER_COLUMN = 30;

/**
 * Blank mark input sheet: 60 students per portrait page in two columns of
 * 30, with a box for every marked component.
 */
export function MarkInputSheet({
  header,
  examName,
  className,
  section,
  subjectName,
  components,
  students,
}: {
  header: HeaderProps;
  examName: string;
  className: string;
  section: string;
  subjectName: string;
  components: string[];
  students: Array<{ name: string; roll: number }>;
}) {
  const pages = pagesOf(students, MARK_ROWS_PER_COLUMN * 2);

  return (
    <>
      {pages.map((page, pageIndex) => (
        <div key={pageIndex} className="sheet-page print-sheet">
          <div className="border-b border-slate-800 pb-2 text-center">
            <SheetLetterhead {...header} />
            <p className="mt-1 font-semibold">{examName}</p>
            <p>Mark Input Sheet</p>
            <p className="mt-1 font-semibold">
              Class: {className} &nbsp;|&nbsp; Section: {section} &nbsp;|&nbsp; Subject:{" "}
              {subjectName}
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-8">
            {[0, 1].map((column) => {
              const rows = page.slice(
                column * MARK_ROWS_PER_COLUMN,
                (column + 1) * MARK_ROWS_PER_COLUMN,
              );
              return (
                <table key={column} className="mark-table print-table w-full">
                  <thead>
                    <tr>
                      <th style={{ width: "var(--sheet-sl-width)" }}>Sl</th>
                      <th style={{ width: "var(--sheet-roll-width)" }}>Roll</th>
                      <th className="text-left" style={{ width: "var(--sheet-name-width)" }}>
                        Student Name
                      </th>
                      {components.map((component) => (
                        <th key={component} style={{ width: "var(--sheet-col-width)" }}>
                          {component}
                        </th>
                      ))}
                      <th style={{ width: "var(--sheet-total-width)" }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: MARK_ROWS_PER_COLUMN }, (_, row) => {
                      const student = rows[row];
                      return (
                        <tr key={row}>
                          <td>
                            {student
                              ? pageIndex * MARK_ROWS_PER_COLUMN * 2 +
                                column * MARK_ROWS_PER_COLUMN +
                                row +
                                1
                              : ""}
                          </td>
                          <td>{student?.roll ?? ""}</td>
                          <td className="text-left">{student?.name ?? ""}</td>
                          {components.map((component) => (
                            <td key={component} />
                          ))}
                          <td className="bg-slate-50" />
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              );
            })}
          </div>

          <div className="mt-8 flex justify-between">
            <p className="w-40 border-t border-slate-800 pt-1 text-center text-xs">
              Teacher Signature
            </p>
            <p className="w-48 border-t border-slate-800 pt-1 text-center text-xs">
              Head of Institute Sign
            </p>
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * A student's examination attendance sheet for a year: a page per student
 * with a signature table for each of two exams.
 */
export function StudentAttendanceSheet({
  header,
  academicYear,
  student,
  exams,
  minRows = 8,
}: {
  header: HeaderProps;
  academicYear: string;
  student: {
    name: string;
    roll: number;
    code: string;
    className: string;
    section: string;
    group: string;
  };
  exams: Array<{ name: string; subjects: Array<{ name: string; code: string | null }> }>;
  /** Blank rows are added up to this many, so there is room to write. */
  minRows?: number;
}) {
  const meta = (
    <div className="space-y-1 text-xs">
      <div className="flex justify-between">
        <span>
          <span className="font-semibold">Student Name:</span> {student.name}
        </span>
        <span>
          <span className="font-semibold">Roll No.:</span> {student.roll}
        </span>
        <span>
          <span className="font-semibold">Student ID:</span> {student.code}
        </span>
      </div>
      <div className="flex justify-between">
        <span>
          <span className="font-semibold">Class:</span> {student.className}
        </span>
        <span>
          <span className="font-semibold">Section:</span> {student.section}
        </span>
        <span>
          <span className="font-semibold">Group:</span> {student.group}
        </span>
      </div>
    </div>
  );

  return (
    <div className="sheet-page print-sheet">
      <SheetLetterhead {...header} />
      <p className="mt-1 text-center text-sm font-semibold">
        Academic Year: {academicYear}
      </p>
      <p className="text-center text-sm font-bold uppercase tracking-wide">
        Examination Attendance Sheet
      </p>

      {exams.map((exam) => {
        const rows = Array.from(
          { length: Math.max(minRows, exam.subjects.length) },
          (_, index) => exam.subjects[index],
        );
        return (
          <div key={exam.name} className="mt-4">
            <p className="text-center text-sm font-bold uppercase">{exam.name}</p>
            <div className="mt-1">{meta}</div>
            <table className="print-table mt-1 w-full text-xs">
              <thead>
                <tr>
                  <th style={{ width: "13%" }}>Date</th>
                  <th className="text-left" style={{ width: "33%" }}>Subject Name</th>
                  <th style={{ width: "14%" }}>Subject Code</th>
                  <th style={{ width: "20%" }}>Student&apos;s Signature</th>
                  <th style={{ width: "20%" }}>
                    Invigilator&apos;s
                    <br />
                    Signature
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((subject, index) => (
                  <tr key={index} className="h-6">
                    <td />
                    <td className="text-left">{subject?.name}</td>
                    <td>{subject?.code}</td>
                    <td />
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

/** Style hooks the sheet controls write; see the mark sheet CSS variables. */
export const sheetStyleVars = {
  "--sheet-font": "12px",
  "--sheet-col-width": "38px",
  "--sheet-total-width": "44px",
  "--sheet-name-width": "150px",
  "--sheet-sl-width": "28px",
  "--sheet-roll-width": "34px",
} as CSSProperties;
