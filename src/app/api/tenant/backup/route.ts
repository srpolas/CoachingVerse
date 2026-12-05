import { getSession } from "@/lib/auth/session";
import { canUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Downloads a JSON snapshot of the tenant's operational data. Authentication is
 * the tenant session cookie; Settings edit permission is required.
 */
export async function GET() {
  const session = await getSession();
  if (!session || session.kind !== "tenant") {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  if (!(await canUser(session, "Settings", "edit"))) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const projectId = session.projectId;
  const [
    classes,
    houses,
    subjects,
    students,
    teachers,
    staffs,
    exams,
    attendance,
    invoices,
    transactions,
  ] = await Promise.all([
    prisma.class.findMany({ where: { projectId } }),
    prisma.house.findMany({ where: { projectId } }),
    prisma.subject.findMany({ where: { projectId } }),
    prisma.student.findMany({ where: { projectId } }),
    prisma.teacher.findMany({ where: { projectId } }),
    prisma.staff.findMany({ where: { projectId } }),
    prisma.exam.findMany({ where: { projectId } }),
    prisma.attendance.findMany({ where: { projectId }, take: 50_000 }),
    prisma.feeInvoice.findMany({ where: { projectId } }),
    prisma.feeTransaction.findMany({ where: { projectId } }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    projectSlug: session.projectSlug,
    counts: {
      classes: classes.length,
      houses: houses.length,
      subjects: subjects.length,
      students: students.length,
      teachers: teachers.length,
      staffs: staffs.length,
      exams: exams.length,
      attendance: attendance.length,
      invoices: invoices.length,
      transactions: transactions.length,
    },
    classes,
    houses,
    subjects,
    students,
    teachers,
    staffs,
    exams,
    attendance,
    invoices,
    transactions,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="backup-${session.projectSlug}-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}
