import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export default async function AdmitCardPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string }>;
}) {
  const slug = (await params).project;
  const { examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id: examId, projectId: project.id, deletedAt: null },
    include: { class: true },
  });
  if (!exam) notFound();

  const [cards, settings, routines] = await Promise.all([
    prisma.admitCard.findMany({
      where: { projectId: project.id, examId: exam.id },
      include: {
        student: {
          include: { house: { select: { name: true } } },
        },
      },
      orderBy: { student: { roll: "asc" } },
    }),
    prisma.projectSetting.findUnique({ where: { projectId: project.id } }),
    prisma.examRoutine.findMany({
      where: { projectId: project.id, examId: exam.id },
      include: { subject: { select: { name: true } } },
      orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Print admit cards"
        description={`${cards.length} cards · ${exam.name} · ${exam.class.name}`}
        actions={<PrintButton label="Print" />}
      />

      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        {cards.map((card) => (
          <div
            key={card.id}
            className="break-inside-avoid rounded-xl border-2 border-slate-800 bg-white p-5 text-slate-900"
          >
            <div className="border-b border-slate-300 pb-2 text-center">
              <p className="text-lg font-bold">
                {settings?.orgName ?? project.name}
              </p>
              <p className="text-xs">{settings?.address ?? ""}</p>
              <p className="mt-1 text-sm font-semibold uppercase tracking-wide">
                Admit Card
              </p>
              <p className="text-xs">
                {exam.name} · {exam.class.name}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <p>
                <span className="text-slate-500">Name:</span> {card.student.name}
              </p>
              <p>
                <span className="text-slate-500">Roll:</span> {card.student.roll}
              </p>
              <p>
                <span className="text-slate-500">Student ID:</span>{" "}
                {card.student.code}
              </p>
              <p>
                <span className="text-slate-500">Section:</span>{" "}
                {card.student.house.name}
              </p>
              <p>
                <span className="text-slate-500">Card no:</span> {card.cardNumber}
              </p>
              <p>
                <span className="text-slate-500">Group:</span>{" "}
                {card.student.group.replace("_", " ")}
              </p>
            </div>

            {routines.length > 0 ? (
              <table className="mt-3 w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-1 py-0.5 text-left">
                      Subject
                    </th>
                    <th className="border border-slate-300 px-1 py-0.5">Date</th>
                    <th className="border border-slate-300 px-1 py-0.5">Time</th>
                    <th className="border border-slate-300 px-1 py-0.5">Room</th>
                  </tr>
                </thead>
                <tbody>
                  {routines
                    .filter((routine) => routine.subject)
                    .map((routine) => (
                      <tr key={routine.id}>
                        <td className="border border-slate-300 px-1 py-0.5">
                          {routine.subject?.name}
                        </td>
                        <td className="border border-slate-300 px-1 py-0.5 text-center">
                          {formatDate(routine.examDate)}
                        </td>
                        <td className="border border-slate-300 px-1 py-0.5 text-center">
                          {routine.startTime ?? "—"}
                        </td>
                        <td className="border border-slate-300 px-1 py-0.5 text-center">
                          {routine.roomNo ?? "—"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : null}

            <div className="mt-8 flex justify-between text-[10px]">
              <p className="border-t border-slate-400 pt-1">Student signature</p>
              <p className="border-t border-slate-400 pt-1">Principal</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
