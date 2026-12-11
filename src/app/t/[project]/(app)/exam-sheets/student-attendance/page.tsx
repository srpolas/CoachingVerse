import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { StudentAttendanceSheet } from "@/components/print/exam-sheets";
import { ExamSheetTabs } from "@/components/exams/document-tabs";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import {
  documentFilters,
  loadClassSheetStudents,
} from "@/lib/exam-documents";
import { filterStudents } from "@/lib/exam-sheets";
import { reportOptions, reportOrg } from "@/lib/report-data";
import { groupLabel, GROUP_OPTIONS } from "@/lib/academic";

export const metadata = { title: "Student attendance sheet" };

type Query = {
  classId?: string;
  houseId?: string;
  group?: string;
  roll?: string;
  year?: string;
  first?: string;
  second?: string;
};

export default async function StudentAttendanceSheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Query>;
}) {
  const { project: slug } = await params;
  const {
    classId = "",
    houseId = "",
    group = "",
    roll = "",
    year = "",
    first = "",
    second = "",
  } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const sections = options.sections.filter((section) => section.classId === classId);
  const yearValue = year || defaultAcademicYear();

  // The sheets need a class and the names of the two exams.
  const ready = Boolean(
    classId && first.trim() && second.trim() && yearValue.trim(),
  );
  const students = ready
    ? filterStudents(
        await loadClassSheetStudents(project.id, classId),
        {
          ...documentFilters({ houseId, group }),
          startRoll: Number(roll) || null,
          endRoll: Number(roll) || null,
        },
      )
    : [];
  const org = ready ? await reportOrg(project.id) : null;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title="Student attendance sheet"
          description="A signature page for each student of a class, covering two exams of the year."
          actions={students.length > 0 ? <PrintButton label="Print sheets" /> : undefined}
        />
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Class
            <Select name="classId" defaultValue={classId} required className="w-36">
              <option value="">Select a class</option>
              {options.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.label}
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
                  {section.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Group
            <Select name="group" defaultValue={group} className="w-40">
              <option value="">All groups</option>
              {GROUP_OPTIONS
                .filter((option) => option.value !== "COMMON")
                .map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Specific roll
            <Input name="roll" type="number" min={1} defaultValue={roll} placeholder="All rolls" className="w-28" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Academic year
            <Input name="year" defaultValue={yearValue} placeholder="2026" required className="w-28" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            First exam name
            <Input name="first" defaultValue={first} placeholder="Pre-test examination – 2026" required className="w-60" />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Second exam name
            <Input name="second" defaultValue={second} placeholder="Test examination – 2027" required className="w-60" />
          </label>
          <Button type="submit" variant="outline">
            Show sheets
          </Button>
        </form>
        <ExamSheetTabs active="student" query={{ classId }} />
      </div>

      {!classId ? (
        <EmptyState title="Choose a class" description="Pick a class and name the two exams to get a sheet for each student." />
      ) : !ready ? (
        <EmptyState title="Name the two exams" description="Fill in the academic year and both exam names." />
      ) : students.length === 0 ? (
        <EmptyState title="No students to list" description="No active student matches these filters." />
      ) : (
        <>
          <p className="no-print text-sm text-muted-foreground">
            {students.length} sheet{students.length === 1 ? "" : "s"} · one per student · portrait A4
          </p>
          <PageSetup size="A4 portrait" margin="8mm 10mm" />
          <div className="mx-auto max-w-[190mm] space-y-6">
            {students.map((student) => (
              <StudentAttendanceSheet
                key={student.id}
                header={{
                  org: org ?? { name: project.name },
                  phone: org?.phone,
                  email: org?.email,
                }}
                academicYear={yearValue.trim()}
                student={{
                  name: student.name,
                  roll: student.roll,
                  code: student.code,
                  className: options.classes.find((cls) => cls.id === classId)?.label ?? "",
                  section: student.houseName,
                  group: groupLabel(student.group),
                }}
                exams={[
                  { name: first.trim(), subjects: student.subjectList },
                  { name: second.trim(), subjects: student.subjectList },
                ]}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The year a school year is named by: 2026 for the 2026–2027 session. */
function defaultAcademicYear(): string {
  const now = new Date();
  // A session that begins mid-year is named by the earlier year.
  return String(now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1);
}
