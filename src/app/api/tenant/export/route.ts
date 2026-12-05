import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { canUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\n");
}

const MODULES: Record<string, string> = {
  students: "Students",
  teachers: "Teachers",
  staffs: "Staffs",
};

/** CSV export for students, teachers or staff. Permission follows the module. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || session.kind !== "tenant") {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const kind = request.nextUrl.searchParams.get("kind") ?? "students";
  const moduleKey = MODULES[kind];
  if (!moduleKey) {
    return NextResponse.json({ error: "Unknown export." }, { status: 400 });
  }
  if (!(await canUser(session, moduleKey, "view"))) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const projectId = session.projectId;
  let csv = "";
  if (kind === "students") {
    const rows = await prisma.student.findMany({
      where: { projectId, deletedAt: null },
      include: { class: { select: { name: true } }, house: { select: { name: true } } },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
    });
    csv = toCsv(
      ["code", "roll", "name", "class", "section", "guardianName", "guardianMobile", "status"],
      rows.map((row) => [
        row.code,
        row.roll,
        row.name,
        row.class.name,
        row.house.name,
        row.guardianName,
        row.guardianMobile,
        row.status,
      ]),
    );
  } else if (kind === "teachers") {
    const rows = await prisma.teacher.findMany({
      where: { projectId, deletedAt: null },
      orderBy: { name: "asc" },
    });
    csv = toCsv(
      ["code", "name", "designation", "mobile", "email", "status"],
      rows.map((row) => [row.code, row.name, row.designation, row.mobile, row.email, row.status]),
    );
  } else {
    const rows = await prisma.staff.findMany({
      where: { projectId, deletedAt: null },
      orderBy: { name: "asc" },
    });
    csv = toCsv(
      ["code", "name", "designation", "mobile", "email", "status"],
      rows.map((row) => [row.code, row.name, row.designation, row.mobile, row.email, row.status]),
    );
  }

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
