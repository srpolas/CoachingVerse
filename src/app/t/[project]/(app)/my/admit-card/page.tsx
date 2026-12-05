import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantRole } from "@/lib/auth/guards";
import { loadPortalStudent } from "@/lib/portal";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My admit card" };
export const dynamic = "force-dynamic";

export default async function PortalAdmitCardPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantRole(project, ["STUDENT"]);

  const student = await loadPortalStudent(session);
  if (!student) {
    return (
      <div className="space-y-4">
        <PageHeader title="My admit card" />
        <p className="text-sm text-muted-foreground">
          No student profile is linked to this account. Please contact the office.
        </p>
      </div>
    );
  }

  const exams = await prisma.exam.findMany({
    where: {
      projectId: project.id,
      classId: student.classId,
      deletedAt: null,
    },
    include: {
      routines: {
        include: { subject: { select: { name: true } } },
        orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
      },
    },
    orderBy: { startDate: "asc" },
    take: 6,
  });

  const orgName = project.settings?.orgName ?? project.name;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="My admit card"
          description="Your exam admit cards. Bring a printed copy with you."
        />
      </div>

      {exams.length === 0 ? (
        <p className="text-sm text-muted-foreground">No exams yet.</p>
      ) : (
        exams.map((exam) => (
          <div
            key={exam.id}
            className="rounded-xl border border-border bg-card p-6 print:border-black"
          >
            <div className="flex items-start gap-4 border-b border-border pb-4 text-center">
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
              ) : null}
            </div>

            <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Name:</span>{" "}
                <span className="font-semibold">{student.name}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Code:</span> {student.code}
              </p>
              <p>
                <span className="text-muted-foreground">Roll:</span> {student.roll}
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
                      <td className="py-1 pr-3">{formatDate(routine.examDate)}</td>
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
      )}
    </div>
  );
}
