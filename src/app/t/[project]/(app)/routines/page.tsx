import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { ReportFilters } from "@/components/results/report-filters";
import { RoutineGridForm, type RoutineGridRow } from "@/components/exams/routine-grid";
import { RoomAllocationForm } from "@/components/exams/room-allocation-form";
import { RoutineTabs, type RoutineTab } from "@/components/exams/document-tabs";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { loadExamDocuments } from "@/lib/exam-documents";
import { filterStudents, routineFor } from "@/lib/exam-sheets";
import { rollInRange } from "@/lib/exam-rooms";
import { reportOptions } from "@/lib/report-data";
import { deleteRoutine } from "@/server/actions/exams";
import {
  GENDER_OPTIONS,
  RELIGION_OPTIONS,
} from "@/components/exams/document-filter-controls";

export const metadata = { title: "Exam routines" };

export default async function RoutinesPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; examId?: string; tab?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "", examId = "", tab: tabParam = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const options = await reportOptions(project.id);
  const data = examId ? await loadExamDocuments(project.id, examId) : null;
  // An exam of another institution must not open.
  if (examId && !data) notFound();
  const tab: RoutineTab = tabParam === "rooms" ? "rooms" : "dates";

  const rows: RoutineGridRow[] = (data?.subjects ?? []).map((subject) => {
    const routine = routineFor(data?.routines ?? [], subject.subjectId, null);
    return {
      subjectId: subject.subjectId,
      name: subject.name,
      code: subject.code,
      date: routine?.examDate ?? null,
      startTime: routine?.startTime ?? null,
      endTime: routine?.endTime ?? null,
      roomNo: routine?.roomNo ?? null,
    };
  });
  const allocations = (data?.routines ?? []).filter((row) => !row.subjectId);
  const sections = options.sections.filter(
    (section) => section.classId === data?.exam.classId,
  );
  const sectionName = (houseId: string | null) =>
    houseId ? (sections.find((section) => section.id === houseId)?.label ?? "—") : "All sections";
  const hasDates = rows.some((row) => row.date);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exam routines"
        description="Each subject's exam date, time and room, and which rolls sit in which room."
        actions={
          data && hasDates ? (
            <Link href={`/routines/print?examId=${data.exam.id}`}>
              <Button variant="outline">Print routine</Button>
            </Link>
          ) : undefined
        }
      />
      <div className="no-print space-y-4">
        <ReportFilters
          classes={options.classes}
          exams={options.exams}
          sections={options.sections}
          value={{ classId, examId, houseId: "", group: "" }}
          showSection={false}
          showGroup={false}
          submitLabel="Load routine"
        />
        {data ? <RoutineTabs active={tab} examId={data.exam.id} /> : null}
      </div>

      {data && tab === "dates" ? <RoutineGridForm examId={data.exam.id} rows={rows} /> : null}

      {data && tab === "rooms" ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-1 text-sm font-semibold">Allocate a room</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Seat tokens and admit cards show the room of the most specific
              allocation that matches a student.
            </p>
            <RoomAllocationForm
              examId={data.exam.id}
              sections={sections.map((section) => ({ id: section.id, name: section.label }))}
              roster={data.students}
            />
          </div>

          <Table>
            <THead>
              <TR>
                <TH>Section</TH>
                <TH>Gender</TH>
                <TH>Religion</TH>
                <TH>Roll range</TH>
                <TH>Room</TH>
                <TH>Students</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {allocations.length === 0 ? (
                <EmptyRow colSpan={7} message="No rooms allocated yet." />
              ) : (
                allocations.map((row) => {
                  const count = filterStudents(data.students, {
                    houseId: row.houseId,
                    gender: row.gender,
                    religion: row.religion,
                  }).filter((student) => rollInRange(student.roll, row.rollRange)).length;
                  return (
                    <TR key={row.id}>
                      <TD>{sectionName(row.houseId)}</TD>
                      <TD>
                        {row.gender
                          ? (GENDER_OPTIONS.find((option) => option.value === row.gender)?.label ?? row.gender)
                          : "All"}
                      </TD>
                      <TD>
                        {row.religion
                          ? (RELIGION_OPTIONS.find((option) => option.value === row.religion)?.label ?? row.religion)
                          : "All"}
                      </TD>
                      <TD className="font-medium">{row.rollRange ?? "—"}</TD>
                      <TD className="font-medium">{row.roomNo ?? "—"}</TD>
                      <TD>{count}</TD>
                      <TD className="text-right">
                        <ConfirmForm
                          action={deleteRoutine}
                          hidden={{ id: row.id }}
                          confirmText="Remove this room allocation?"
                          variant="ghost"
                        >
                          Remove
                        </ConfirmForm>
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </div>
      ) : null}
    </div>
  );
}
