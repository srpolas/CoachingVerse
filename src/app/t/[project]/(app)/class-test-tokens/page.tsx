import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { SeatTokenGrid, type SeatToken } from "@/components/print/seat-tokens";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { DocumentFilterControls } from "@/components/exams/document-filter-controls";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { documentFilters } from "@/lib/exam-documents";
import { filterStudents } from "@/lib/exam-sheets";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";

export const metadata = { title: "Class test seat tokens" };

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
};

export default async function ClassTestTokensPage({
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
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const data = classId && examId
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  if (examId && !data) notFound();
  const org = data ? await reportOrg(project.id) : null;

  const students = data
    ? filterStudents(data.students, documentFilters({ houseId, group, gender, religion, startRoll, endRoll }))
    : [];
  // Everyone listed sits in the one room given, else the first room of the routine.
  const testRoom = data?.tests.find((test) => test.roomNo)?.roomNo ?? null;
  const tokenRoom = room.trim() || testRoom || "N/A";
  const examLabel = suffix
    ? `${suffix} · ${data?.exam.sheetName ?? ""}`
    : `Class test · ${data?.exam.sheetName ?? ""}`;

  const tokens: SeatToken[] = students.map((student) => ({
    key: student.id,
    org: org?.name || project.name,
    exam: examLabel,
    className: data?.className ?? "",
    section: student.houseName,
    roll: student.roll,
    room: tokenRoom,
    name: student.name,
    code: student.code,
  }));

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Class test seat tokens"
          description="Slips for the door of a class test: seat number, room and student."
          actions={tokens.length > 0 ? <PrintButton label="Print tokens" /> : undefined}
        />
        <ClassTestFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          suffixes={options.suffixes}
          value={{ classId, examId, houseId, suffix }}
          submitLabel="Show tokens"
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Group
            <select
              name="group"
              defaultValue={group}
              className="block h-10 w-40 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All groups</option>
              <option value="SCIENCE">Science</option>
              <option value="HUMANITIES">Humanities</option>
              <option value="BUSINESS_STUDIES">Business studies</option>
            </select>
          </label>
          <DocumentFilterControls value={{ gender, religion, startRoll, endRoll }} rolls />
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Room no.
            <Input name="room" defaultValue={room} placeholder={testRoom ?? "From the routine"} className="w-36" />
          </label>
        </ClassTestFilters>
        <ClassTestTabs active="tokens" query={{ classId, examId, houseId, suffix }} />
      </div>

      {data ? (
        tokens.length === 0 ? (
          <EmptyState
            title="No students found"
            description="No active student matches the chosen routine and filters."
          />
        ) : (
          <SeatTokenGrid tokens={tokens} />
        )
      ) : null}
    </div>
  );
}
