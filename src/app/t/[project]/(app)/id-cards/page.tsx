import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { CardStatusForm } from "@/components/id-cards/card-status-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { canUser, requireTenantSession } from "@/lib/auth/guards";

export const metadata = { title: "ID cards" };
export const dynamic = "force-dynamic";

type Target = "STUDENT" | "TEACHER" | "STAFF";

type Person = {
  id: string;
  name: string;
  code: string;
  roll?: number;
  className?: string;
  designation?: string | null;
  idCardStatus: string | null;
  idCardPrintCount: number;
};

export default async function IdCardsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ targetType?: string; classId?: string }>;
}) {
  const slug = (await params).project;
  const { targetType = "STUDENT", classId = "" } = await searchParams;
  const target: Target = ["STUDENT", "TEACHER", "STAFF"].includes(targetType)
    ? (targetType as Target)
    : "STUDENT";

  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  const session = await requireTenantSession(project);
  const canEdit = await canUser(session, "IdCards", "edit");

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: { numericalOrder: "asc" },
  });

  let people: Person[] = [];
  if (target === "STUDENT") {
    const students = await prisma.student.findMany({
      where: {
        projectId: project.id,
        status: "ACTIVE",
        deletedAt: null,
        ...(classId ? { classId } : {}),
      },
      include: { class: { select: { name: true } } },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
      take: 500,
    });
    people = students.map((student) => ({
      id: student.id,
      name: student.name,
      code: student.code,
      roll: student.roll,
      className: student.class.name,
      idCardStatus: student.idCardStatus,
      idCardPrintCount: student.idCardPrintCount,
    }));
  } else if (target === "TEACHER") {
    const teachers = await prisma.teacher.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
      take: 500,
    });
    people = teachers.map((teacher) => ({
      id: teacher.id,
      name: teacher.name,
      code: teacher.code,
      designation: teacher.designation,
      idCardStatus: teacher.idCardStatus,
      idCardPrintCount: teacher.idCardPrintCount,
    }));
  } else {
    const staff = await prisma.staff.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { name: "asc" },
      take: 500,
    });
    people = staff.map((member) => ({
      id: member.id,
      name: member.name,
      code: member.code,
      designation: member.designation,
      idCardStatus: member.idCardStatus,
      idCardPrintCount: member.idCardPrintCount,
    }));
  }

  const printHref = `/id-cards/print?targetType=${target}${classId ? `&classId=${classId}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="ID cards"
        description="Track card production and print cards."
        actions={
          <>
            <Link href={printHref}>
              <Button variant="outline">Print cards</Button>
            </Link>
            <Link href="/id-cards/templates">
              <Button variant="outline">Card templates</Button>
            </Link>
          </>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs font-medium">
          Card type
          <Select name="targetType" defaultValue={target} className="w-40">
            <option value="STUDENT">Students</option>
            <option value="TEACHER">Teachers</option>
            <option value="STAFF">Staff</option>
          </Select>
        </label>
        {target === "STUDENT" ? (
          <label className="space-y-1 text-xs font-medium">
            Class
            <Select name="classId" defaultValue={classId} className="w-44">
              <option value="">All classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>

      <Table>
        <THead>
          <TR>
            <TH>Name</TH>
            <TH>Code</TH>
            {target === "STUDENT" ? (
              <>
                <TH>Class</TH>
                <TH>Roll</TH>
              </>
            ) : (
              <TH>Designation</TH>
            )}
            <TH>Printed</TH>
            {canEdit ? <TH>Status</TH> : null}
          </TR>
        </THead>
        <TBody>
          {people.length === 0 ? (
            <EmptyRow colSpan={canEdit ? 6 : 5} message="No people in this view." />
          ) : (
            people.map((person) => (
              <TR key={person.id}>
                <TD className="font-medium">{person.name}</TD>
                <TD className="font-mono text-xs">{person.code}</TD>
                {target === "STUDENT" ? (
                  <>
                    <TD>{person.className ?? "—"}</TD>
                    <TD>{person.roll ?? "—"}</TD>
                  </>
                ) : (
                  <TD>{person.designation ?? "—"}</TD>
                )}
                <TD>{person.idCardPrintCount}</TD>
                {canEdit ? (
                  <TD>
                    <CardStatusForm
                      targetType={target}
                      personId={person.id}
                      status={person.idCardStatus}
                    />
                  </TD>
                ) : null}
              </TR>
            ))
          )}
        </TBody>
      </Table>

      {people.length > 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">
          Printing {people.length} card(s) — use the <strong>Print cards</strong> button.
        </Card>
      ) : null}
    </div>
  );
}
