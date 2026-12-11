import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, Plus, Users, FileText } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/layout";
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
import { formatDate } from "@/lib/utils";
import { deleteModelTest, saveModelTest } from "@/server/actions/exams";

export const metadata = { title: "Model tests" };

export default async function ModelTestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ classId?: string; category?: string }>;
}) {
  const { project: slug } = await params;
  const { classId = "", category = "" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, exams, allStudents] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.exam.findMany({
      where: { projectId: project.id, deletedAt: null, category: "MODEL_TEST", ...(classId ? { classId } : {}) },
      include: { class: { select: { name: true } }, _count: { select: { subjects: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.student.findMany({
      where: { projectId: project.id, deletedAt: null, status: "ACTIVE", ...(classId ? { classId } : {}) },
      select: { id: true, code: true, name: true, roll: true, classId: true, house: { select: { name: true } } },
      orderBy: { roll: "asc" },
    }),
  ]);

  const studentById = new Map(allStudents.map((s) => [s.id, s]));
  const enrolledByExam = new Map<string, Set<string>>();
  for (const exam of exams) {
    const enrolled = await prisma.examStudent.findMany({
      where: { projectId: project.id, examId: exam.id },
      select: { studentId: true },
    });
    enrolledByExam.set(exam.id, new Set(enrolled.map((e) => e.studentId)));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model tests"
        description="Model tests: choose students, add subjects, and manage the test."
        actions={
          <Link href="/model-tests/new">
            <Button>
              <Plus className="h-4 w-4" /> New model test
            </Button>
          </Link>
        }
      />
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, code…" className="w-72" onChange={(e) => {
              const q = e.target.value.toLowerCase();
              const rows = document.querySelectorAll("tbody tr");
              rows.forEach((row) => {
                const text = row.textContent.toLowerCase();
                row.classList.toggle("hidden", !text.includes(q));
              });
            }} />
          </label>
          <label className="space-y-1 text-xs font-medium text-muted-foreground">
            Class
            <Select name="classId" defaultValue={classId} className="w-36" onChange={(e) => window.location.href = `/model-tests?classId=${e.target.value}`}>
              <option value="">All classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>{cls.name}</option>
              ))}
            </Select>
          </label>
        </div>
      </div>

      {exams.length === 0 ? (
        <EmptyState
          title="No model tests yet"
          description="Create your first model test to get started."
        />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Code</TH>
              <TH>Class</TH>
              <TH>Start date</TH>
              <TH>End date</TH>
              <TH>Students</TH>
              <TH>Subjects</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {exams.map((exam) => {
              const enrolled = enrolledByExam.get(exam.id) ?? new Set();
              const subjectsCount = exam._count?.subjects ?? 0;
              return (
                <TR key={exam.id}>
                  <TD className="font-medium">{exam.name}</TD>
                  <TD className="text-muted-foreground">{exam.code}</TD>
                  <TD>{exam.class.name}</TD>
                  <TD>{exam.startDate ? formatDate(exam.startDate) : "—"}</TD>
                  <TD>{exam.endDate ? formatDate(exam.endDate) : "—"}</TD>
                  <TD>
                    <Badge tone="neutral">{enrolled.size}</Badge>
                  </TD>
                  <TD>{subjectsCount}</TD>
                  <TD className="text-right">
                    <Link href={`/model-tests/${exam.id}`} className="text-sm font-medium text-primary hover:underline">Open</Link>
                    <span className="mx-2 text-muted-foreground">|</span>
                    <Link href={`/model-tests/${exam.id}/students`} className="text-sm font-medium text-primary hover:underline">Students</Link>
                    <span className="mx-2 text-muted-foreground">|</span>
                    <Link href={`/model-tests/${exam.id}/subjects`} className="text-sm font-medium text-primary hover:underline">Subjects</Link>
                    <span className="mx-2 text-muted-foreground">|</span>
                    <ConfirmForm
                      action={deleteModelTest}
                      hidden={{ id: exam.id }}
                      confirmText="Delete this model test and all its subjects and students?"
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
    </div>
  );
}
