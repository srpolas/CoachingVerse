import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { AttendanceGrid } from "@/components/attendance/attendance-grid";
import { Card } from "@/components/ui/card";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { userClassScope } from "@/lib/class-scope";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { sendAbsentSms, syncMachineAttendance } from "@/server/actions/attendance";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { calendarDate, calendarDateInput, parseCalendarDate } from "@/lib/utils";

export const metadata = { title: "Digital attendance" };

function todayValue() {
  return calendarDateInput();
}

export default async function DigitalAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; houseId?: string; date?: string }>;
}) {
  const slug = (await params).project;
  const { classId = "", houseId = "", date = todayValue() } = await searchParams;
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
    include: {
      houses: {
        where: { deletedAt: null },
        orderBy: { order: "asc" },
        select: { id: true, name: true },
      },
    },
  });
  const selectedClass = classes.find((cls) => cls.id === classId);

  const dateValue = parseCalendarDate(date) ?? calendarDate();
  type StudentLite = { id: string; code: string; name: string; roll: number };
  type AttendanceLite = { studentId: string; status: string };
  let students: StudentLite[] = [];
  let existing: AttendanceLite[] = [];

  if (selectedClass) {
    const [studentRows, attendanceRows] = await Promise.all([
      prisma.student.findMany({
        where: {
          projectId: project.id,
          classId: selectedClass.id,
          deletedAt: null,
          ...(houseId ? { houseId } : {}),
        },
        orderBy: { roll: "asc" },
        select: { id: true, code: true, name: true, roll: true },
      }),
      prisma.attendance.findMany({
        where: {
          projectId: project.id,
          classId: selectedClass.id,
          date: dateValue,
          subjectId: null,
        },
        select: { studentId: true, status: true },
      }),
    ]);
    students = studentRows;
    existing = attendanceRows;
  }

  const statusMap = new Map(
    existing.map((record) => [record.studentId, record.status]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Digital attendance"
        description="Select a class and date, then tap rows to toggle attendance."
      />
      <AttendanceTabs active="/attendance/digital" />

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Sync biometric machine</h2>
        <RecordForm
          action={syncMachineAttendance}
          submitLabel="Sync attendance"
          fields={[
            {
              name: "date",
              label: "Date",
              type: "date",
              required: true,
              defaultValue: date,
            },
            {
              name: "classId",
              label: "Class (optional)",
              type: "select",
              options: [
                { value: "", label: "All classes" },
                ...classes.map((cls) => ({ value: cls.id, label: cls.name })),
              ],
            },
          ]}
        />
      </Card>

      <form method="get" className="flex flex-wrap items-end gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Class</label>
          <Select name="classId" defaultValue={classId} className="w-44">
            <option value="">Select class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Section</label>
          <Select name="houseId" defaultValue={houseId} className="w-40">
            <option value="">All sections</option>
            {selectedClass?.houses.map((house) => (
              <option key={house.id} value={house.id}>
                {house.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Date</label>
          <Input name="date" type="date" defaultValue={date} className="w-44" />
        </div>
        <Button type="submit" variant="outline">
          Load
        </Button>
      </form>

      {selectedClass ? (
        <AttendanceGrid
          classId={selectedClass.id}
          date={date}
          students={students.map((student) => ({
            id: student.id,
            code: student.code,
            name: student.name,
            roll: student.roll,
            status: statusMap.get(student.id) ?? "ABSENT",
          }))}
        />
      ) : (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Select a class to load the attendance sheet.
        </p>
      )}

      <Card className="p-5">
        <h2 className="mb-1 text-sm font-semibold">Message the absentees&apos; guardians</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Sends one message to the guardian of each student marked absent on
          this date. A student already messaged for the same day is skipped, so
          the button can be pressed again without repeating.
        </p>
        <ConfirmForm
          action={sendAbsentSms}
          hidden={{ date, ...(selectedClass ? { classId: selectedClass.id } : {}) }}
          confirmText={`Send an absence message for ${date}${selectedClass ? ` in ${selectedClass.name}` : ""}? Students already messaged that day are skipped.`}
        >
          Send absent messages
        </ConfirmForm>
      </Card>
    </div>
  );
}
