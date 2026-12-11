import type { ComponentProps } from "react";
import type { AdmitCardSettings } from "@/lib/exam-documents";
import {
  dateStamp,
  dayName,
  timeRange,
  type AdmitScheduleRow,
} from "@/lib/exam-sheets";

export type AdmitCardDocumentProps = ComponentProps<typeof AdmitCardDocument>;

const NAVY = "#1e2a5a";

const INSTRUCTIONS = [
  "Candidates must bring the admit card and show it to the invigilator on duty.",
  "Candidates are advised to enter the examination hall 15 minutes before the exam starts.",
  "No unfair means are allowed in the examination.",
  "No communication device (mobile) can be brought to the exam centre.",
];

/** The print margin setting as a CSS length; "10mm" when it is not one. */
export function admitMargin(settings: AdmitCardSettings): string {
  const margin = settings.margin.trim();
  return /^\d+(\.\d+)?(mm|cm|in|pt|px)$/.test(margin) ? margin : "10mm";
}

/** Paper size and margin the print page is set up with. */
export function admitPageSetup(settings: AdmitCardSettings) {
  return {
    size: `${settings.pageSize.toLowerCase()} portrait` as
      | "a4 portrait"
      | "letter portrait"
      | "legal portrait",
    margin: admitMargin(settings),
  };
}

/**
 * One student's admit card. The same card is printed by the office and shown
 * to the student; `qrUrl` is the image of the link to its verification page.
 */
export function AdmitCardDocument({
  org,
  settings,
  examName,
  student,
  room,
  schedule,
  cardNumber,
  qrUrl,
  twoInOne = false,
}: {
  org: {
    name: string;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    logoUrl?: string | null;
    headerUrl?: string | null;
    signatureUrl?: string | null;
  };
  settings: AdmitCardSettings;
  examName: string;
  student: {
    name: string;
    code: string;
    className: string;
    roll: number;
    section: string | null;
    group: string;
    photoUrl: string | null;
  };
  room: string;
  schedule: AdmitScheduleRow[];
  cardNumber?: string | null;
  qrUrl: string | null;
  /** Half the width; two cards are printed side by side on a page. */
  twoInOne?: boolean;
}) {
  const contact = [
    settings.showAddress ? org.address : null,
    settings.showAddress && org.phone ? `Ph: ${org.phone}` : null,
    settings.showAddress && org.email ? `Email: ${org.email}` : null,
  ].filter((part): part is string => Boolean(part));
  const compact = twoInOne ? "text-[10px]" : "text-xs";

  const details: Array<[string, React.ReactNode]> = [
    ["Exam Name", examName],
    ["Student Name", student.name],
    ["Student ID", student.code],
    ["Class", student.className],
    ["Roll", student.roll],
    ["Section / Group", `${student.section ?? "N/A"} / ${student.group}`],
    [
      "Room No",
      <span key="room" className="font-semibold text-red-700">
        {room}
      </span>,
    ],
  ];
  if (cardNumber) details.push(["Card No", cardNumber]);

  return (
    <div className={twoInOne ? "admit-card two-in-one" : "admit-card"}>
      {org.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logoUrl} alt="" className="watermark" />
      ) : null}

      {settings.showHeader ? (
        <div className="border-b pb-1 text-center" style={{ borderColor: NAVY }}>
          {org.headerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={org.headerUrl}
              alt={org.name}
              className={`mx-auto w-full object-contain ${twoInOne ? "max-h-14" : "max-h-24"}`}
            />
          ) : (
            <div className="relative">
              {org.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={org.logoUrl}
                  alt=""
                  className="absolute left-0 top-0 h-14 w-14 object-contain"
                />
              ) : null}
              <p
                className={`font-serif font-bold uppercase ${twoInOne ? "text-lg" : "text-3xl"}`}
                style={{ color: NAVY }}
              >
                {org.name}
              </p>
              {contact.length > 0 ? (
                <p className={`${twoInOne ? "text-[9px]" : "text-xs"} text-slate-700`}>
                  {contact.join(" | ")}
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <p className="my-2 text-center">
        <span
          className={`inline-block rounded px-7 font-bold uppercase tracking-widest text-white ${twoInOne ? "py-0.5 text-xs" : "py-1 text-sm"}`}
          style={{ background: NAVY }}
        >
          Admit Card
        </span>
      </p>

      <div className="flex items-start gap-3">
        <dl className={`min-w-0 flex-1 space-y-0.5 ${compact}`}>
          {details.map(([label, value]) => (
            <div key={label} className="flex gap-1">
              <dt className={`${twoInOne ? "w-[72px]" : "w-28"} shrink-0 text-slate-500`}>
                {label}
              </dt>
              <dd className="min-w-0 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex shrink-0 items-end gap-2">
          {settings.showPhoto ? (
            <div
              className={`flex items-center justify-center overflow-hidden border border-slate-400 bg-white ${
                twoInOne ? "h-14 w-12" : "h-20 w-16"
              }`}
            >
              {student.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={student.photoUrl} alt="Student" className="h-full w-full object-cover" />
              ) : (
                <span className="text-[9px] text-slate-400">PHOTO</span>
              )}
            </div>
          ) : null}
          {qrUrl ? (
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt="Verification code"
                width={twoInOne ? 64 : 88}
                height={twoInOne ? 64 : 88}
                className="mx-auto"
              />
              <p className="text-[9px] font-medium tracking-wide">VERIFY ME</p>
            </div>
          ) : null}
        </div>
      </div>

      <table className={`mt-2 w-full border-collapse text-center ${twoInOne ? "text-[9px]" : "text-[11px]"}`}>
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-1 py-0.5" style={{ width: "17%" }}>Date</th>
            <th className="border border-slate-400 px-1 py-0.5" style={{ width: "15%" }}>Day Name</th>
            <th className="border border-slate-400 px-1 py-0.5" style={{ width: "10%" }}>Code</th>
            <th className="border border-slate-400 px-1 py-0.5">Subject Name</th>
            <th className="border border-slate-400 px-1 py-0.5" style={{ width: "25%" }}>Time</th>
          </tr>
        </thead>
        <tbody>
          {schedule.length === 0 ? (
            <tr>
              <td colSpan={5} className="border border-slate-400 px-1 py-1 text-slate-500">
                Exam dates have not been announced yet.
              </td>
            </tr>
          ) : (
            schedule.map((row) => (
              <tr key={row.subjectId}>
                <td className="border border-slate-400 px-1 py-0.5">
                  {row.date ? dateStamp(row.date) : "N/A"}
                </td>
                <td className="border border-slate-400 px-1 py-0.5">
                  {row.date ? dayName(row.date) : "—"}
                </td>
                <td className="border border-slate-400 px-1 py-0.5">{row.code ?? "---"}</td>
                <td className="border border-slate-400 px-1 py-0.5 text-left">
                  {row.name}
                  {row.fourth ? " (4th)" : ""}
                </td>
                <td className="border border-slate-400 px-1 py-0.5">
                  {timeRange(row.startTime, row.endTime)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div
        className={`flex items-end justify-between gap-4 ${twoInOne ? "mt-auto pt-3" : "mt-3"}`}
      >
        <div className={`${twoInOne ? "text-[8px]" : "text-[10px]"} leading-snug`}>
          <p className="font-bold">Instructions:</p>
          <ol>
            {INSTRUCTIONS.map((line, index) => (
              <li key={line}>
                {String(index + 1).padStart(2, "0")}. {line}
              </li>
            ))}
          </ol>
        </div>
        <div className={`w-32 shrink-0 text-center ${twoInOne ? "text-[9px]" : "text-[10px]"}`}>
          {org.signatureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={org.signatureUrl}
              alt=""
              className={`mx-auto object-contain ${twoInOne ? "h-8" : "h-10"}`}
            />
          ) : (
            <div className={twoInOne ? "h-8" : "h-10"} />
          )}
          <span className="block border-t border-slate-500 pt-0.5">Principal Signature</span>
        </div>
      </div>
    </div>
  );
}
