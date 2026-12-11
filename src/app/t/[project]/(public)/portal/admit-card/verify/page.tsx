import { notFound } from "next/navigation";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { verifyAdmitCardLink } from "@/lib/admit-verify";
import { groupLabel } from "@/lib/academic";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Admit card verification" };
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active student",
  INACTIVE: "Inactive",
  TC: "Transfer certificate issued",
};

function Unverified({ orgName }: { orgName: string }) {
  return (
    <div className="mx-auto max-w-lg space-y-3 p-6 text-center">
      <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
      <h1 className="text-xl font-semibold">Admit card not verified</h1>
      <p className="text-sm text-muted-foreground">
        This code does not match an admit card issued by {orgName}. Scan the
        whole code on the card again.
      </p>
    </div>
  );
}

/**
 * Where the code on an admit card leads. The link is signed when the card is
 * printed, so only a real card opens a student's details.
 */
export default async function VerifyAdmitCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ s?: string; e?: string; k?: string }>;
}) {
  const { project: slug } = await params;
  const { s = "", e = "", k = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const orgName = project.settings?.orgName ?? project.name;

  if (!verifyAdmitCardLink(s, e, k || null)) {
    return <Unverified orgName={orgName} />;
  }

  const [exam, student, card] = await Promise.all([
    prisma.exam.findFirst({
      where: { id: e, projectId: project.id, deletedAt: null },
      select: { name: true, resultSheetName: true },
    }),
    prisma.student.findFirst({
      where: { id: s, projectId: project.id, deletedAt: null },
      select: {
        name: true,
        code: true,
        roll: true,
        status: true,
        group: true,
        photoUrl: true,
        class: { select: { name: true } },
        house: { select: { name: true } },
      },
    }),
    prisma.admitCard.findFirst({
      where: { projectId: project.id, examId: e, studentId: s },
      select: { cardNumber: true, printedAt: true },
    }),
  ]);
  // The exam or the student record has since been removed.
  if (!exam || !student) return <Unverified orgName={orgName} />;

  const rows: Array<[string, string]> = [
    ["Student ID", student.code],
    ["Roll", String(student.roll)],
    ["Class", student.class.name],
    ["Section", student.house.name],
    ["Group", groupLabel(student.group)],
    ["Exam", exam.resultSheetName || exam.name],
  ];
  if (card?.cardNumber) rows.push(["Card number", card.cardNumber]);
  if (card?.printedAt) rows.push(["Printed on", formatDateTime(card.printedAt)]);

  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center gap-3 bg-emerald-600 p-4 text-white">
          <BadgeCheck className="h-8 w-8 shrink-0" />
          <div>
            <p className="font-semibold">Admit card verified</p>
            <p className="text-xs text-emerald-50">{orgName}</p>
          </div>
        </div>
        <div className="flex items-start gap-4 p-5">
          {student.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={student.photoUrl}
              alt={student.name}
              className="h-24 w-20 shrink-0 rounded-lg border border-border object-cover"
            />
          ) : (
            <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              No photo
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{student.name}</p>
            <p className="text-sm text-muted-foreground">
              {STATUS_LABEL[student.status] ?? student.status}
            </p>
          </div>
        </div>
        <dl className="space-y-1.5 border-t border-border p-5 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="w-32 shrink-0 text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
