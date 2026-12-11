import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { AttendanceSheet } from "@/components/print/exam-sheets";
import { ReportFilters } from "@/components/results/report-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { ExamSheetTabs } from "@/components/exams/document-tabs";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  documentFilters,
  loadExamDocuments,
} from "@/lib/exam-documents";
import {
  filterStudents,
  routineFor,
  sheetSubjects,
  shortDate,
} from "@/lib/exam-sheets";
import { reportOptions, reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";

export const metadata = { title: "Exam attendance sheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  group?: string;
  gender?: string;
  religion?: string;
  startRoll?: string;
  endRoll?: string;
  /** Printed on the sheet as the room of everyone listed. */
  room?: string;
  /** "without" leaves out the invigilator signature row. */
  sign?: string;
};

export default async function AttendanceSheetPage({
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

  const options = await reportOptions(project.id);
  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  // An exam of another institution must not print.
  if (examId && !data) notFound();

  const filters = documentFilters({ houseId, group, gender, religion, startRoll, endRoll });
  const students = data ? filterStudents(data.students, filters) : [];
  const subjects = data ? sheetSubjects(data.subjects, data.routines, students) : [];
  const org = data ? await reportOrg(project.id) : null;
  const sectionName = filters.houseId
    ? (options.sections.find((section) => section.id === filters.houseId)?.label ?? "N/A")
    : "N/A";

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Exam attendance sheet"
          description="One signature column per subject for every student of a room or section."
          actions={students.length > 0 ? <PrintButton label="Print sheet" /> : undefined}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId, group }}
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
        </ReportFilters>
        <ExamSheetTabs active="attendance" query={{ classId, examId, houseId, group, gender, religion }} />
      </div>

      {data ? (
        students.length === 0 ? (
          <EmptyState title="No students to list" description="No active student matches these filters." />
        ) : (
          <>
            <p className="no-print text-sm text-muted-foreground">
              {students.length} student{students.length === 1 ? "" : "s"} · {subjects.length}{" "}
              subject{subjects.length === 1 ? "" : "s"} · landscape A4
            </p>
            <PageSetup size="A4 landscape" margin="10mm" />
            <div className="mx-auto max-w-[277mm]">
              <AttendanceSheet
                header={{
                  org: org ?? { name: project.name },
                  phone: org?.phone,
                  email: org?.email,
                }}
                title="Examinee Attendance Sheet"
                lines={[
                  { label: "Exam", value: data.exam.sheetName },
                  { label: "Class", value: data.exam.className },
                  { label: "Section", value: sectionName },
                  { label: "Group", value: filters.group ? groupLabel(filters.group) : "All" },
                  ...(room.trim() ? [{ label: "Room no.", value: room.trim() }] : []),
                ]}
                columns={subjects.map((subject) => {
                  const routine = routineFor(data.routines, subject.subjectId, filters.houseId);
                  return {
                    label: subject.name,
                    date: routine?.examDate ? shortDate(routine.examDate) : "---",
                  };
                })}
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
