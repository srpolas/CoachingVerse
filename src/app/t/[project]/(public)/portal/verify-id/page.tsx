import { notFound } from "next/navigation";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { verifyIdLink } from "@/lib/id-verify";

export const metadata = { title: "ID card verification" };
export const dynamic = "force-dynamic";

/**
 * Where the code on an ID card leads: the office reads it to check that the
 * card belongs to the person holding it.
 */
export default async function VerifyIdPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ s?: string; k?: string }>;
}) {
  const { project: slug } = await params;
  const { s = "", k = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const orgName = project.settings?.orgName ?? project.name;

  if (!verifyIdLink(s, k || null)) {
    return (
      <div className="mx-auto max-w-lg space-y-3 p-6 text-center">
        <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
        <h1 className="text-xl font-semibold">ID card not verified</h1>
        <p className="text-sm text-muted-foreground">
          This code does not match an ID card issued by {orgName}.
        </p>
      </div>
    );
  }

  const student = await prisma.student.findFirst({
    where: { id: s, projectId: project.id, deletedAt: null },
    select: {
      name: true,
      code: true,
      roll: true,
      status: true,
      photoUrl: true,
      class: { select: { name: true } },
      house: { select: { name: true } },
    },
  });
  if (!student) {
    return (
      <div className="mx-auto max-w-lg space-y-3 p-6 text-center">
        <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
        <h1 className="text-xl font-semibold">ID card not verified</h1>
        <p className="text-sm text-muted-foreground">The student record no longer exists.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center gap-3 bg-emerald-600 p-4 text-white">
          <BadgeCheck className="h-8 w-8 shrink-0" />
          <div>
            <p className="font-semibold">ID card verified</p>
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
              {student.code} · Roll {student.roll}
            </p>
            <p className="text-sm text-muted-foreground">
              {student.class.name} · {student.house.name}
            </p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wide text-emerald-700">
              {student.status === "ACTIVE" ? "Active student" : student.status}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
