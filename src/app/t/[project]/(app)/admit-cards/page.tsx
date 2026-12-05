import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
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
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { generateAdmitCards } from "@/server/actions/exams";

export const metadata = { title: "Admit cards" };

export default async function AdmitCardsPage({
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

  const cards = selectedExam
    ? await prisma.admitCard.findMany({
        where: { projectId: project.id, examId: selectedExam.id },
        include: { student: { select: { name: true, code: true, roll: true } } },
        orderBy: { student: { roll: "asc" } },
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admit cards"
        description="Generate and print admit cards with seat tokens for an exam."
        actions={
          selectedExam && cards.length > 0 ? (
            <Link href={`/admit-cards/print?examId=${selectedExam.id}`}>
              <Button>
                <Printer className="h-4 w-4" /> Print all
              </Button>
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
          Load
        </Button>
      </form>

      {selectedExam ? (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
            <p className="flex-1 text-muted-foreground">
              {cards.length} admit card{cards.length === 1 ? "" : "s"} generated
              for {selectedExam.name}. Generating again only adds missing cards.
            </p>
            <ConfirmForm
              action={generateAdmitCards}
              hidden={{ examId: selectedExam.id }}
              confirmText="Generate admit cards and seat tokens for every active student in this class?"
              variant="default"
            >
              Generate cards
            </ConfirmForm>
          </div>

          <Table>
            <THead>
              <TR>
                <TH>Roll</TH>
                <TH>Student</TH>
                <TH>Student ID</TH>
                <TH>Card number</TH>
                <TH>Printed</TH>
              </TR>
            </THead>
            <TBody>
              {cards.length === 0 ? (
                <EmptyRow colSpan={5} message="No admit cards generated yet." />
              ) : (
                cards.map((card) => (
                  <TR key={card.id}>
                    <TD>{card.student.roll}</TD>
                    <TD className="font-medium">{card.student.name}</TD>
                    <TD className="text-muted-foreground">{card.student.code}</TD>
                    <TD>{card.cardNumber}</TD>
                    <TD>{card.printed ? "Yes" : "No"}</TD>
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
