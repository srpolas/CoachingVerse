import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "General reports" };

export default async function GeneralReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; houseId?: string; status?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "", houseId = "", status = "ACTIVE" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);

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

  const students = selectedClass
    ? await prisma.student.findMany({
        where: {
          projectId: project.id,
          classId: selectedClass.id,
          deletedAt: null,
          ...(houseId ? { houseId } : {}),
          ...(status && status !== "ALL" ? { status: status as never } : {}),
        },
        include: {
          house: { select: { name: true } },
          class: { select: { name: true } },
          feeAccount: { select: { balance: true } },
        },
        orderBy: { roll: "asc" },
      })
    : [];

  const links = [
    {
      href: "/exam-sheets/attendance",
      title: "Exam attendance sheet",
      body: "Signature columns for an exam, landscape A4.",
    },
    {
      href: "/exam-sheets/student-attendance",
      title: "Student examination sheets",
      body: "One signature page per student for two exams.",
    },
    {
      href: "/attendance/reports",
      title: "Attendance summary",
      body: "Percentages and collegiate status by date range.",
    },
    {
      href: "/attendance/reports/monthly",
      title: "Monthly attendance",
      body: "Every day of a month for a class.",
    },
    {
      href: "/results",
      title: "Tabulation sheet",
      body: "Exam results with grades and positions.",
    },
    {
      href: "/portal/api-docs",
      title: "Partner API",
      body: "Read-only student and teacher directories for integrations.",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="General reports"
        description="Lists and printed documents that do not belong to one exam."
        actions={selectedClass ? <PrintButton label="Print student list" /> : undefined}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 hover:bg-muted/40"
          >
            <p className="font-semibold">{link.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{link.body}</p>
          </Link>
        ))}
      </div>

      <div className="no-print">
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
            Status
            <Select name="status" defaultValue={status} className="w-36">
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="TC">Transferred</option>
              <option value="ALL">All</option>
            </Select>
          </label>
          <Button type="submit" variant="outline">
            Show the list
          </Button>
        </form>
      </div>

      {!selectedClass ? (
        <EmptyState title="Choose a class" description="Pick a class to print its student list." />
      ) : (
        <>
          <PageSetup size="A4 portrait" margin="12mm" />
          <div className="print-sheet mx-auto max-w-[190mm]">
            <div className="border-b-2 border-slate-800 pb-2 text-center text-slate-900">
              <p className="text-lg font-bold uppercase">
                {project.settings?.orgName ?? project.name}
              </p>
              <p className="text-sm font-semibold">
                Student list · {selectedClass.name}
                {houseId
                  ? ` · ${sections.find((section) => section.id === houseId)?.name ?? ""}`
                  : ""}
              </p>
            </div>
            <Table className="mt-3">
              <THead>
                <TR>
                  <TH>Roll</TH>
                  <TH>Student ID</TH>
                  <TH>Name</TH>
                  <TH>Section</TH>
                  <TH>Group</TH>
                  <TH>Guardian mobile</TH>
                  <TH>Status</TH>
                </TR>
              </THead>
              <TBody>
                {students.length === 0 ? (
                  <EmptyRow colSpan={7} message="No student matches this list." />
                ) : (
                  students.map((student) => (
                    <TR key={student.id}>
                      <TD>{student.roll}</TD>
                      <TD className="font-mono text-xs">{student.code}</TD>
                      <TD className="font-medium">{student.name}</TD>
                      <TD>{student.house.name}</TD>
                      <TD>{student.group}</TD>
                      <TD className="font-mono text-xs">
                        {student.guardianMobile ?? student.studentMobile ?? "—"}
                      </TD>
                      <TD>{student.status}</TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
