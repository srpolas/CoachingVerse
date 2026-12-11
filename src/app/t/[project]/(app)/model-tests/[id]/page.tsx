import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList, FileText, Pencil, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Model test" };

export default async function ModelTestDetailPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const exam = await prisma.exam.findFirst({
    where: { id, projectId: project.id, deletedAt: null, category: "MODEL_TEST" },
    include: {
      class: { select: { name: true } },
      subjects: {
        include: {
          subject: { select: { name: true, code: true } },
          components: { orderBy: { order: "asc" } },
        },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      },
      students: {
        include: {
          student: {
            select: { name: true, code: true, roll: true, house: { select: { name: true } } },
          },
        },
        orderBy: { student: { roll: "asc" } },
      },
      _count: { select: { marks: true } },
    },
  });
  if (!exam) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.name}
        description={[exam.code, exam.class.name, "Model test"].join(" · ")}
        actions={
          <>
            <Link href={`/marks?examId=${exam.id}`}>
              <Button variant="outline">
                <ClipboardList className="h-4 w-4" /> Mark entry
              </Button>
            </Link>
            <Link href={`/results?examId=${exam.id}`}>
              <Button variant="outline">
                <FileText className="h-4 w-4" /> Results
              </Button>
            </Link>
            <Link href={`/model-tests/${exam.id}/students`}>
              <Button variant="outline">
                <Users className="h-4 w-4" /> Students
              </Button>
            </Link>
            <Link href={`/model-tests/${exam.id}/subjects`}>
              <Button variant="outline">
                <Pencil className="h-4 w-4" /> Subjects
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Start", value: exam.startDate ? formatDate(exam.startDate) : "—" },
          { label: "End", value: exam.endDate ? formatDate(exam.endDate) : "—" },
          { label: "Students", value: String(exam.students.length) },
          { label: "Grades saved", value: String(exam._count.marks) },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-lg font-semibold">{item.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subjects</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH>Subject</TH>
                <TH>Code</TH>
                <TH>Components</TH>
                <TH>Full mark</TH>
                <TH>Pass mark</TH>
              </TR>
            </THead>
            <TBody>
              {exam.subjects.length === 0 ? (
                <EmptyRow colSpan={5} message="No subjects yet. Add them on the subjects page." />
              ) : (
                exam.subjects.map((subject) => (
                  <TR key={subject.id}>
                    <TD className="font-medium">{subject.subject.name}</TD>
                    <TD className="text-muted-foreground">{subject.subject.code ?? "—"}</TD>
                    <TD>
                      {subject.components.map((component) => component.label).join(", ") || "—"}
                    </TD>
                    <TD>{Number(subject.fullMark)}</TD>
                    <TD>{Number(subject.overallPassMark)}</TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Students</CardTitle>
        </CardHeader>
        <CardContent>
          {exam.students.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nobody chosen, so the test takes the whole class roster.{" "}
              <Link href={`/model-tests/${exam.id}/students`} className="text-primary hover:underline">
                Choose students
              </Link>
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {exam.students.map((row) => (
                <Badge key={row.id} tone="neutral">
                  {row.student.roll} · {row.student.name} · {row.student.house.name}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
