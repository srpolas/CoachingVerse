import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Input, Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { MarkInputSheet, sheetStyleVars } from "@/components/print/exam-sheets";
import { MarkSheetControls } from "@/components/print/mark-sheet-controls";
import { ClassTestFilters } from "@/components/exams/class-test-filters";
import { ClassTestTabs } from "@/components/exams/class-test-tabs";
import { classTestOptions } from "@/lib/class-test-options";
import { loadClassTests } from "@/lib/class-test-data";
import { documentFilters } from "@/lib/exam-documents";
import { filterStudents, takesSubject } from "@/lib/exam-sheets";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { reportOrg } from "@/lib/report-data";
import { groupLabel } from "@/lib/academic";

export const metadata = { title: "Class test mark input sheet" };

type Query = {
  classId?: string;
  examId?: string;
  houseId?: string;
  suffix?: string;
  group?: string;
};

export default async function ClassTestMarkInputSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "", houseId = "", suffix = "", group = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await classTestOptions(project.id);
  const data = classId && examId
    ? await loadClassTests(project.id, { classId, mainExamId: examId, houseId, suffix })
    : null;
  if (examId && !data) notFound();

  // The marks are per-test; a mark input sheet is for one test, so we pick one.
  // If multiple tests share the name (the routine), we show them one at a time.
  const testIds = data?.tests.map((test) => test.id) ?? [];
  const test = data?.tests.find((t) => suffix === "" || t.testName.endsWith(` ${suffix}`)) ?? data?.tests[0] ?? null;
  const filters = documentFilters({ houseId, group });
  const students = data && test
    ? filterStudents(data.students, filters).filter((student) => takesSubject(student, test.subjectId))
    : [];
  const org = data ? await reportOrg(project.id) : null;
  const sectionName = houseId
    ? (options.sections.find((section) => section.id === houseId)?.label ?? "N/A")
    : "All sections";

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Class test mark input sheet"
          description="A blank sheet for one test of the routine: 60 students per page, with a box for each mark."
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
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Group
            <Select name="group" defaultValue={group} className="w-40">
              <option value="">All groups</option>
              <option value="SCIENCE">Science</option>
              <option value="HUMANITIES">Humanities</option>
              <option value="BUSINESS_STUDIES">Business studies</option>
            </Select>
          </label>
        </ClassTestFilters>
        <ClassTestTabs active="sheets" query={{ classId, examId, houseId, suffix }} />
        {students.length > 0 ? <MarkSheetControls /> : null}
      </div>

      {data ? (
        !test ? (
          <EmptyState title="This routine has no tests" description="Schedule a routine first." />
        ) : students.length === 0 ? (
          <EmptyState title="No students to list" description="No active student matches these filters." />
        ) : (
          <>
            <p className="no-print text-sm text-muted-foreground">
              {students.length} student{students.length === 1 ? "" : "s"} · {test.testName} · portrait A4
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
                className={data.className}
                section={sectionName}
                subjectName={test.testName}
                components={["Mark"]}
                students={students.map((student) => ({ name: student.name, roll: student.roll }))}
              />
            </div>
          </>
        )
      ) : null}
    </div>
  );
}
