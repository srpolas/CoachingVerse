import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteTimeSchedule, saveTimeSchedule } from "@/server/actions/attendance";

export const metadata = { title: "Attendance timings" };

export default async function AttendanceSchedulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; id?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "", id = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const classScope = await userClassScope(session);
  const allowedClassId =
    classId && (!classScope || classScope.includes(classId)) ? classId : "";
  const scopedClass = allowedClassId
    ? { classId: allowedClassId }
    : classScope
      ? { classId: { in: classScope } }
      : {};

  const [classes, sections, schedules] = await Promise.all([
    prisma.class.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(classScope ? { id: { in: classScope } } : {}),
      },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.house.findMany({
      where: { projectId: project.id, deletedAt: null, ...scopedClass },
      orderBy: { order: "asc" },
      select: { id: true, name: true, classId: true },
    }),
    prisma.timeSchedule.findMany({
      where: { projectId: project.id, ...scopedClass },
      include: { class: { select: { name: true } }, house: { select: { name: true } } },
      orderBy: [{ class: { numericalOrder: "asc" } }, { houseId: "asc" }],
    }),
  ]);
  const editing = schedules.find((row) => row.id === id);
  const sectionOptions = sections.map((section) => ({
    value: section.id,
    label: section.name,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance timings"
        description="When a day starts and ends for a class or section, and the times that count as late or absent."
      />
      <div className="no-print space-y-4">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Class
            <select
              name="classId"
              defaultValue={classId}
              className="block h-10 w-40 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
          >
            Show timings
          </button>
        </form>
        <AttendanceTabs active="/attendance/schedules" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{editing ? "Edit a timing" : "Add a timing"}</CardTitle>
          <p className="text-sm text-muted-foreground">
            A section&apos;s own timing wins over the class&apos;s. Times are
            clocks in the institution&apos;s time zone.
          </p>
        </CardHeader>
        <CardContent>
          <RecordForm
            action={saveTimeSchedule}
            submitLabel={editing ? "Save timing" : "Add timing"}
            hidden={editing ? { classId: editing.classId, houseId: editing.houseId ?? "" } : {}}
            fields={[
              ...(editing
                ? []
                : [
                    {
                      name: "classId",
                      label: "Class",
                      type: "select" as const,
                      required: true,
                      options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
                      defaultValue: classId,
                    },
                    {
                      name: "houseId",
                      label: "Section",
                      type: "select" as const,
                      options: [{ value: "", label: "Whole class" }, ...sectionOptions],
                      defaultValue: "",
                    },
                  ]),
              { name: "inTime", label: "Day starts", type: "time", defaultValue: editing?.inTime ?? "09:00" },
              { name: "outTime", label: "Day ends", type: "time", defaultValue: editing?.outTime ?? "16:00" },
              {
                name: "lateCountTime",
                label: "Later than this counts as late",
                type: "time",
                defaultValue: editing?.lateCountTime ?? "",
              },
              {
                name: "lateTime",
                label: "Late marks from",
                type: "time",
                defaultValue: editing?.lateTime ?? "",
              },
              {
                name: "absentTime",
                label: "Absent after",
                type: "time",
                defaultValue: editing?.absentTime ?? "",
              },
              {
                name: "exitStartTime",
                label: "Early leave from",
                type: "time",
                defaultValue: editing?.exitStartTime ?? "",
              },
              {
                name: "serviceCsv",
                label: "Service CSV",
                placeholder: "3",
                defaultValue: editing?.serviceCsv ?? "3",
                hint: "The code the attendance machine uses for this service.",
              },
              {
                name: "absentPercentage",
                label: "Absence percentage limit",
                type: "number",
                min: 0,
                max: 100,
                step: "0.01",
                defaultValue:
                  editing?.absentPercentage == null
                    ? ""
                    : String(Number(editing.absentPercentage)),
                hint: "A student above this becomes non-collegiate; blank uses the settings.",
              },
              {
                name: "allowEarlyLeave",
                label: "Allow leaving early",
                type: "checkbox",
                defaultValue: editing?.allowEarlyLeave ?? false,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Class</TH>
            <TH>Section</TH>
            <TH>Day</TH>
            <TH>Late from</TH>
            <TH>Absent after</TH>
            <TH>Absence limit</TH>
            <TH>Early leave</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {schedules.length === 0 ? (
            <EmptyRow colSpan={8} message="No timing yet. A class without one uses its first timing or the institution's defaults." />
          ) : (
            schedules.map((row) => (
              <TR key={row.id}>
                <TD className="font-medium">{row.class.name}</TD>
                <TD>{row.house?.name ?? "Whole class"}</TD>
                <TD>
                  {row.inTime} – {row.outTime}
                </TD>
                <TD>{row.lateCountTime ?? row.lateTime ?? "—"}</TD>
                <TD>{row.absentTime ?? "—"}</TD>
                <TD>
                  {row.absentPercentage == null ? "—" : `${Number(row.absentPercentage)}%`}
                </TD>
                <TD>{row.allowEarlyLeave ? "Allowed" : "Not allowed"}</TD>
                <TD className="text-right">
                  <a
                    href={`/attendance/schedules?classId=${row.classId}&id=${row.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Edit
                  </a>
                  <span className="mx-2 text-muted-foreground">|</span>
                  <ConfirmForm
                    action={deleteTimeSchedule}
                    hidden={{ id: row.id }}
                    confirmText="Remove this timing?"
                    variant="ghost"
                  >
                    Remove
                  </ConfirmForm>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
