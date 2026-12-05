import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { lookupStudent } from "@/lib/public";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Admit card" };
export const dynamic = "force-dynamic";

type Lookup = Awaited<ReturnType<typeof lookupStudent>>;
type AdmitStudent = Extract<Lookup, { ok: true }>["student"];

export default async function PublicAdmitCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ code?: string; mobile?: string }>;
}) {
  const { project: slug } = await params;
  const { code = "", mobile = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  let error = "";
  let student: AdmitStudent | null = null;
  let cards: Awaited<ReturnType<typeof loadCards>> = [];

  async function loadCards(projectId: string, classId: string) {
    return prisma.exam.findMany({
      where: { projectId, classId, deletedAt: null },
      include: {
        routines: {
          include: { subject: { select: { name: true } } },
          orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
        },
      },
      orderBy: { startDate: "asc" },
      take: 6,
    });
  }

  if (code.trim() && mobile.trim()) {
    const lookup = await lookupStudent(project.id, code, mobile);
    if (!lookup.ok) {
      error = lookup.reason;
    } else {
      student = lookup.student;
      cards = await loadCards(project.id, lookup.student.classId);
    }
  }

  const orgName = project.settings?.orgName ?? project.name;
  const settings = project.settings;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Admit card"
          description="Download your admit card with your student code and a contact number on file."
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium">
            Student code
            <Input name="code" defaultValue={code} className="w-44" />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Guardian / student mobile
            <Input name="mobile" defaultValue={mobile} className="w-52" />
          </label>
          <Button type="submit">Show admit card</Button>
        </form>
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      </div>

      {student ? (
        cards.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No upcoming exams have an admit card yet.
          </p>
        ) : (
          cards.map((exam) => (
            <div
              key={exam.id}
              className="rounded-xl border border-border bg-card p-6 print:border-black"
            >
              <div className="flex items-start gap-4 border-b border-border pb-4 text-center">
                {settings?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.logoUrl}
                    alt=""
                    className="h-14 w-14 rounded object-contain"
                  />
                ) : null}
                <div className="flex-1">
                  <h1 className="text-lg font-bold">{orgName}</h1>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground">
                    Admit card
                  </p>
                  <p className="text-sm font-medium">
                    {exam.name} · {student.class.name}
                  </p>
                  {exam.startDate ? (
                    <p className="text-xs text-muted-foreground">
                      {formatDate(exam.startDate)}
                      {exam.endDate ? ` – ${formatDate(exam.endDate)}` : ""}
                    </p>
                  ) : null}
                </div>
                {student.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={student.photoUrl}
                    alt=""
                    className="h-16 w-16 rounded border border-border object-cover"
                  />
                ) : (
                  <span className="flex h-16 w-16 items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                    Photo
                  </span>
                )}
              </div>

              <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  <span className="text-muted-foreground">Name:</span>{" "}
                  <span className="font-semibold">{student.name}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">Code:</span>{" "}
                  {student.code}
                </p>
                <p>
                  <span className="text-muted-foreground">Roll:</span>{" "}
                  {student.roll}
                </p>
                <p>
                  <span className="text-muted-foreground">Section:</span>{" "}
                  {student.house?.name ?? "—"}
                </p>
              </div>

              {exam.routines.length > 0 ? (
                <table className="mt-4 w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="py-1 pr-3 font-semibold">Date</th>
                      <th className="py-1 pr-3 font-semibold">Subject</th>
                      <th className="py-1 pr-3 font-semibold">Time</th>
                      <th className="py-1 font-semibold">Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exam.routines.map((routine) => (
                      <tr key={routine.id} className="border-b border-border/60">
                        <td className="py-1 pr-3">
                          {formatDate(routine.examDate)}
                        </td>
                        <td className="py-1 pr-3">
                          {routine.subject?.name ?? "General"}
                        </td>
                        <td className="py-1 pr-3">
                          {routine.startTime ?? "—"}
                          {routine.endTime ? ` – ${routine.endTime}` : ""}
                        </td>
                        <td className="py-1">{routine.roomNo ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}

              <div className="no-print mt-4">
                <PrintButton label="Print admit card" />
              </div>
            </div>
          ))
        )
      ) : null}
    </div>
  );
}
