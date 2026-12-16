import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "Monthly attendance" };

const LETTER: Record<string, string> = {
  PRESENT: "P",
  ABSENT: "A",
  LATE: "L",
  LEAVE: "V",
};

type Query = {
  classId?: string;
  houseId?: string;
  month?: string;
  year?: string;
};

export default async function MonthlyAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", houseId = "", month = "", year = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

  const now = new Date();
  const chosenYear = Number(year) || now.getFullYear();
  const chosenMonth = Math.min(12, Math.max(1, Number(month) || now.getMonth() + 1));
  const monthStart = new Date(Date.UTC(chosenYear, chosenMonth - 1, 1));
  const monthEnd = new Date(Date.UTC(chosenYear, chosenMonth, 1));
  const days = Math.round((monthEnd.getTime() - monthStart.getTime()) / 86_400_000);

  const classes = await prisma.class.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      ...(classScope ? { id: { in: classScope } } : {}),
    },
    orderBy: { numericalOrder: "asc" },
    select: { id: true, name: true },
  });
  const selectedClass = classes.find((cls) => cls.id === classId);
  const sections = selectedClass
    ? await prisma.house.findMany({
        where: { projectId: project.id, classId: selectedClass.id, deletedAt: null },
        orderBy: { order: "asc" },
        select: { id: true, name: true },
      })
    : [];

  const [students, records] =
    selectedClass
      ? await Promise.all([
          prisma.student.findMany({
            where: {
              projectId: project.id,
              classId: selectedClass.id,
              status: "ACTIVE",
              deletedAt: null,
              ...(houseId ? { houseId } : {}),
            },
            select: { id: true, name: true, code: true, roll: true },
            orderBy: { roll: "asc" },
          }),
          prisma.attendance.findMany({
            where: {
              projectId: project.id,
              classId: selectedClass.id,
              subjectId: null,
              date: { gte: monthStart, lt: monthEnd },
            },
            select: { studentId: true, date: true, status: true },
          }),
        ])
      : [[], []];

  const byStudent = new Map<string, Map<number, string>>();
  for (const record of records) {
    const day = record.date.getUTCDate();
    const rows = byStudent.get(record.studentId) ?? new Map<number, string>();
    rows.set(day, record.status);
    byStudent.set(record.studentId, rows);
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Monthly attendance"
          description="Every day of a month for a class, one row per student."
          actions={selectedClass ? <PrintButton /> : undefined}
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Class
            <Select name="classId" defaultValue={classId} required className="w-36">
              <option value="">Select a class</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Section
            <Select name="houseId" defaultValue={houseId} className="w-36">
              <option value="">All sections</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Month
            <Select name="month" defaultValue={String(chosenMonth)} className="w-36">
              {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  {new Date(2024, value - 1, 1).toLocaleString("en-GB", { month: "long" })}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Year
            <Input name="year" type="number" defaultValue={chosenYear} className="w-24" />
          </label>
          <Button type="submit" variant="outline">
            Show
          </Button>
        </form>
        <AttendanceTabs active="/attendance/reports" />
      </div>

      {!selectedClass ? (
        <EmptyState title="Choose a class" description="Pick a class and month to see its daily attendance." />
      ) : students.length === 0 ? (
        <EmptyState title="No students" description="No active student matches this class and section." />
      ) : (
        <>
          <PageSetup size="A4 landscape" margin="10mm" />
          <div className="print-sheet mx-auto max-w-[277mm]">
            <div className="border-b-2 border-slate-800 pb-2 text-center text-slate-900">
              <p className="text-lg font-bold uppercase">{project.settings?.orgName ?? project.name}</p>
              <p className="text-sm font-semibold">
                {selectedClass.name} · {new Date(2024, chosenMonth - 1, 1).toLocaleString("en-GB", { month: "long" })} {chosenYear}
              </p>
            </div>
            <table className="print-table mt-3 w-full text-[10px]">
              <thead>
                <tr>
                  <th className="w-8">Roll</th>
                  <th className="text-left">Student</th>
                  {Array.from({ length: days }, (_, index) => (
                    <th key={index} className="w-5 text-center">
                      {index + 1}
                    </th>
                  ))}
                  <th className="w-8">P</th>
                  <th className="w-8">A</th>
                  <th className="w-8">L</th>
                  <th className="w-8">%</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const row = byStudent.get(student.id) ?? new Map<number, string>();
                  const counts = { P: 0, A: 0, L: 0, V: 0 };
                  for (let day = 1; day <= days; day += 1) {
                    const status = row.get(day);
                    if (!status) continue;
                    if (status === "PRESENT") counts.P += 1;
                    else if (status === "ABSENT") counts.A += 1;
                    else if (status === "LATE") counts.L += 1;
                    else counts.V += 1;
                  }
                  const marked = counts.P + counts.A + counts.L + counts.V;
                  const pct = marked === 0 ? 0 : Math.round(((counts.P + counts.L) / marked) * 100);
                  return (
                    <tr key={student.id}>
                      <td className="text-center">{student.roll}</td>
                      <td className="text-left">{student.name}</td>
                      {Array.from({ length: days }, (_, index) => {
                        const status = row.get(index + 1);
                        return (
                          <td key={index} className="text-center">
                            {status ? LETTER[status] : ""}
                          </td>
                        );
                      })}
                      <td className="text-center">{counts.P}</td>
                      <td className="text-center">{counts.A}</td>
                      <td className="text-center">{counts.L}</td>
                      <td className="text-center">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-[10px]">
              P present · A absent · L late · V leave · % includes late with present.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
