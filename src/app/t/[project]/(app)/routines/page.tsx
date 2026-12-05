import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteRoutine, saveRoutine } from "@/server/actions/exams";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Exam routines" };

export default async function RoutinesPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ examId?: string }>;
}) {
  const slug = (await params).project;
  const { examId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exams = await prisma.exam.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { class: { select: { name: true } } },
  });
  const selectedExam = exams.find((exam) => exam.id === examId);

  const [routines, examSubjects] = await Promise.all([
    selectedExam
      ? prisma.examRoutine.findMany({
          where: { projectId: project.id, examId: selectedExam.id },
          include: { subject: { select: { name: true } } },
          orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
        })
      : Promise.resolve([]),
    selectedExam
      ? prisma.examSubject.findMany({
          where: { projectId: project.id, examId: selectedExam.id },
          include: { subject: { select: { name: true } } },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exam routines"
        description="Subject dates, times and rooms for an exam."
        actions={
          selectedExam ? (
            <Link href={`/routines/print?examId=${selectedExam.id}`}>
              <Button variant="outline">Print routine</Button>
            </Link>
          ) : undefined
        }
      />
      <form method="get" className="flex flex-wrap items-center gap-2">
        <Select name="examId" defaultValue={examId} className="w-72">
          <option value="">Select an exam</option>
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.class.name} — {exam.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          Load routine
        </Button>
      </form>

      {selectedExam ? (
        <>
          <RecordForm
            action={saveRoutine}
            submitLabel="Add routine entry"
            hidden={{ examId: selectedExam.id }}
            fields={[
              {
                name: "subjectId",
                label: "Subject",
                type: "select",
                options: [
                  { value: "", label: "General / room allocation" },
                  ...examSubjects.map((examSubject) => ({
                    value: examSubject.subjectId,
                    label: examSubject.subject.name,
                  })),
                ],
              },
              { name: "examDate", label: "Date", type: "date", required: true },
              { name: "startTime", label: "Start time", type: "time" },
              { name: "endTime", label: "End time", type: "time" },
              { name: "roomNo", label: "Room", placeholder: "101" },
            ]}
          />

          <Table>
            <THead>
              <TR>
                <TH>Date</TH>
                <TH>Subject</TH>
                <TH>Start</TH>
                <TH>End</TH>
                <TH>Room</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {routines.length === 0 ? (
                <EmptyRow colSpan={6} message="No routine entries yet." />
              ) : (
                routines.map((routine) => (
                  <TR key={routine.id}>
                    <TD>{formatDate(routine.examDate)}</TD>
                    <TD>{routine.subject?.name ?? "General"}</TD>
                    <TD>{routine.startTime ?? "—"}</TD>
                    <TD>{routine.endTime ?? "—"}</TD>
                    <TD>{routine.roomNo ?? "—"}</TD>
                    <TD className="text-right">
                      <ConfirmForm
                        action={deleteRoutine}
                        hidden={{ id: routine.id }}
                        confirmText="Remove this routine entry?"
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
        </>
      ) : null}
    </div>
  );
}
