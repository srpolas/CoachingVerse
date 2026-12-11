import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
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
import { Select } from "@/components/ui/input";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";
import { deleteExam } from "@/server/actions/exams";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Exams" };

export default async function ExamsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ category?: string; classId?: string }>;
}) {
  const slug = (await params).project;
  const { category = "MAIN", classId = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);

  const isModel = category === "MODEL_TEST";
  const [classes, exams, canEdit] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
    }),
    prisma.exam.findMany({
      where: {
        projectId: project.id,
        category: isModel ? "MODEL_TEST" : "MAIN",
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      include: {
        class: { select: { name: true } },
        _count: { select: { subjects: true, marks: true } },
      },
    }),
    canUser(session, "Exams", "edit"),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isModel ? "Model tests" : "Exams"}
        description={
          isModel
            ? "Selective-participation model tests with their own subjects and marks."
            : "Main exams, subject configuration, mark entry and results."
        }
        actions={
          <>
            <Link href={`/exams/clone?category=${category}`}>
              <Button variant="outline">Clone an exam</Button>
            </Link>
            <Link href={`/exams/new?category=${category}`}>
              <Button>
                <Plus className="h-4 w-4" /> New {isModel ? "model test" : "exam"}
              </Button>
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {[
            { key: "MAIN", label: "Main exams" },
            { key: "MODEL_TEST", label: "Model tests" },
          ].map((tab) => (
            <Link
              key={tab.key}
              href={`/exams?category=${tab.key}`}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                (isModel ? "MODEL_TEST" : "MAIN") === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </div>
        <form method="get" className="flex items-center gap-2">
          <input type="hidden" name="category" value={category} />
          <Select
            name="classId"
            defaultValue={classId}
            className="w-44"
            aria-label="Filter by class"
          >
            <option value="">All classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline" size="sm">
            Filter
          </Button>
        </form>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Exam</TH>
            <TH>Class</TH>
            <TH>Dates</TH>
            <TH>Subjects</TH>
            <TH>Marks</TH>
            <TH>Result</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {exams.length === 0 ? (
            <EmptyRow colSpan={7} message="No exams yet." />
          ) : (
            exams.map((exam) => (
              <TR key={exam.id}>
                <TD>
                  <Link
                    href={`/exams/${exam.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {exam.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{exam.code}</p>
                  {!exam.isVisible ? (
                    <Badge tone="warning">Hidden from lists</Badge>
                  ) : null}
                  {exam.isCombined ? <Badge tone="info">Combined result</Badge> : null}
                </TD>
                <TD>{exam.class.name}</TD>
                <TD className="text-muted-foreground">
                  {exam.startDate ? formatDate(exam.startDate) : "—"}
                  {exam.endDate ? ` – ${formatDate(exam.endDate)}` : ""}
                  {exam.closeDate ? (
                    <span className="block text-xs">
                      Entry closes {formatDate(exam.closeDate)}
                    </span>
                  ) : null}
                </TD>
                <TD>{exam._count.subjects}</TD>
                <TD>{exam._count.marks}</TD>
                <TD>
                  <Badge tone={exam.mainResultPublished ? "success" : "neutral"}>
                    {exam.mainResultPublished ? "Published" : "Draft"}
                  </Badge>
                </TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    {canEdit ? (
                      <Link
                        href={`/exams/${exam.id}/edit`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Edit
                      </Link>
                    ) : null}
                    <Link
                      href={`/results?examId=${exam.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Results
                    </Link>
                    <ConfirmForm
                      action={deleteExam}
                      hidden={{ id: exam.id }}
                      confirmText={`Delete ${exam.name}? Marks stay in the database but the exam is hidden.`}
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
