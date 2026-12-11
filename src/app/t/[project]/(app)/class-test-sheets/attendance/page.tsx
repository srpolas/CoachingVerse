import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AttendanceSheet } from "@/components/print/exam-sheets";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { documentFilters } from "@/lib/exam-documents";
import { filterStudents, takesSubject } from "@/lib/exam-sheets";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";
import { shortDate } from "@/lib/exam-sheets";

export const metadata = { title: "Class test attendance sheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
  group?: string;
  gender?: string;
  religion?: string;
  startRoll?: string;
  endRoll?: string;
  /** Printed as the room of everyone listed; the tests' own rooms otherwise. */
  room?: string;
  /** "without" leaves out the invigilator signature row. */
  sign?: string;
};

export default async function ClassTestAttendanceSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    classId = "",
    examId = "",
    houseId = "",
    suffix = "",
    group = "",
    gender = "",
    religion = "",
    startRoll = "",
    endRoll = "",
    room = "",
    sign = "with",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const data = classId && examId
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  if (examId && !data) notFound();

  const scope = documentFilters({ houseId, group, gender, religion, startRoll, endRoll });
  const students = data
    ? filterStudents(data.students, scope).filter((student) =>
        takesSubject(student, data.tests[0]?.subjectId ?? ""),
      )
    : [];
  const org = data ? await reportOrg(project.id) : null;
  const testRoom = data?.tests.find((test) => test.roomNo)?.roomNo ?? null;
  const tokenRoom = room.trim() || testRoom || "N/A";

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Class test attendance sheet"
          description="One signature column per class test of the routine."
          actions={students.length > 0 ? <PrintButton label="Print sheet" /> : undefined}
        />
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Show sheet"
        >
          <DocumentFilterControls value={{ gender, religion, startRoll, endRoll }} rolls />
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Room no.
            <Input name="room" defaultValue={room} placeholder="Printed on the sheet" className="w-40" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Bottom rows
            <Select name="sign" defaultValue={sign} className="w-56">
              <option value="with">Present count and invigilator signature</option>
              <option value="without">Present count only</option>
            </Select>
          </label>
        </ClassTestFilters>
        <ClassTestTabs active="sheets" query={{ classId, examId, houseId, suffix }} />
      </div>

      {data ? (
        students.length === 0 ? (
          <EmptyState title="No students to list" description="No active student matches these filters." />
        ) : (
          <>
            <p className="no-print text-sm text-muted-foreground">
              {students.length} student{students.length === 1 ? "" : "s"} · {data.tests.length}{" "}
              test{data.tests.length === 1 ? "" : "s"} · landscape A4
            </p>
            <PageSetup size="A4 landscape" margin="10mm" />
            <div className="mx-auto max-w-[277mm]">
              <AttendanceSheet
                header={{
                  org: org ?? { name: project.name },
                  phone: org?.phone,
                  email: org?.email,
                }}
                title="Class Test Attendance Sheet"
                lines={[
                  { label: "Exam", value: data.exam.sheetName },
                  { label: "Class", value: data.className },
                  { label: "Section", value: houseId ? (options.sections.find((s) => s.id === houseId)?.label ?? "N/A") : "All" },
                  { label: "Group", value: scope.group ? groupLabel(scope.group) : "All" },
                  { label: "Routine", value: suffix },
                  ...(room.trim() ? [{ label: "Room no.", value: room.trim() }] : []),
                ]}
                columns={data.tests.map((test) => ({
                  label: test.subjectName,
                  date: test.testDate ? shortDate(new Date(test.testDate)) : "---",
                }))}
                rows={students.map((student) => ({ name: student.name, roll: student.roll }))}
                invigilatorSign={sign !== "without"}
              />
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
