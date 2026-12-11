import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import {
  MarkInputSheet,
  sheetStyleVars,
} from "@/components/print/exam-sheets";
import { MarkSheetControls } from "@/components/print/mark-sheet-controls";
import { ReportFilters } from "@/components/results/report-filters";
import { ExamSheetTabs } from "@/components/exams/document-tabs";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { documentFilters, loadExamDocuments } from "@/lib/exam-documents";
import { filterStudents, takesSubject } from "@/lib/exam-sheets";
import { reportOptions, reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";

export const metadata = { title: "Mark input sheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  group?: string;
  subjectId?: string;
};

export default async function MarkInputSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "", houseId = "", group = "", subjectId = "" } =
    await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  // An exam of another institution must not print.
  if (examId && !data) notFound();

  // A subject of another exam falls back to the first subject of this one.
  const subjects = data?.subjects ?? [];
  const subject =
    subjects.find((row) => row.subjectId === subjectId) ?? subjects[0] ?? null;
  const filters = documentFilters({ houseId, group });
  // Only the students who take the subject get a row.
  const students =
    data && subject
      ? filterStudents(data.students, filters).filter((student) =>
          takesSubject(student, subject.subjectId),
        )
      : [];
  const org = data ? await reportOrg(project.id) : null;
  const sectionName = filters.houseId
    ? (options.sections.find((section) => section.id === filters.houseId)?.label ?? "N/A")
    : "All sections";

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Mark input sheet"
          description="A blank sheet for one subject: 60 students per page, with a box for each marked component."
          actions={students.length > 0 ? <PrintButton label="Print sheet" /> : undefined}
        />
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId, group }}
          submitLabel="Show sheet"
        >
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Subject
            <Select name="subjectId" defaultValue={subject?.subjectId ?? ""} className="w-52">
              {subjects.length === 0 ? <option value="">No subjects</option> : null}
              {subjects.map((row) => (
                <option key={row.subjectId} value={row.subjectId}>
                  {row.name}
                </option>
              ))}
            </Select>
          </label>
        </ReportFilters>
        <ExamSheetTabs active="marks" query={{ classId, examId, houseId, group }} />
        {students.length > 0 ? <MarkSheetControls /> : null}
      </div>

      {data ? (
        !subject ? (
          <EmptyState
            title="This exam has no subjects"
            description="Add subjects to the exam before printing a mark input sheet."
          />
        ) : students.length === 0 ? (
          <EmptyState title="No students to list" description="No active student matches these filters." />
        ) : (
          <>
            <p className="no-print text-sm text-muted-foreground">
              {students.length} student{students.length === 1 ? "" : "s"} ·{" "}
              {subject.components.length > 0
                ? subject.components.join(", ")
                : "no marked components"}{" "}
              · portrait A4
            </p>
            <PageSetup size="A4 portrait" margin="10mm" />
            <div className="mx-auto max-w-[190mm]" style={sheetStyleVars}>
              <MarkInputSheet
                header={{
                  org: org ?? { name: project.name },
                  phone: org?.phone,
                  email: org?.email,
                }}
                examName={data.exam.sheetName}
                className={data.exam.className}
                section={sectionName}
                subjectName={subject.name}
                components={subject.components}
                students={students.map((student) => ({ name: student.name, roll: student.roll }))}
              />
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
