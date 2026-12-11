import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Partner API: read-only student directory for integrations.
 * Auth: X-Api-Key (or ?api_key=) matching the tenant's partnerApiKey.
 */
export async function GET(request: NextRequest) {
  const apiKey =
    request.headers.get("x-api-key") ??
    request.nextUrl.searchParams.get("api_key") ??
    "";
  if (!apiKey) {
    return NextResponse.json({ error: "Missing API key." }, { status: 401 });
  }

  const setting = await prisma.projectSetting.findFirst({
    where: { partnerApiKey: apiKey },
    include: { project: { select: { id: true, status: true } } },
  });
  if (
    !setting ||
    setting.project.status === "ARCHIVED" ||
    setting.project.status === "SUSPENDED"
  ) {
    return NextResponse.json({ error: "Invalid API key." }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? "";
  const classCode = params.get("class") ?? "";
  const status = params.get("status") ?? "ACTIVE";
  const roll = Number(params.get("roll") ?? NaN);
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? 50) || 50));

  const where = {
    projectId: setting.projectId,
    deletedAt: null,
    ...(status && status !== "ALL" ? { status: status as never } : {}),
    ...(Number.isInteger(roll) && roll > 0 ? { roll } : {}),
    ...(classCode
      ? {
          class: {
            OR: [
              { id: classCode },
              { name: { contains: classCode, mode: "insensitive" as const } },
            ],
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { code: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [students, total] = await Promise.all([
    prisma.student.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        roll: true,
        session: true,
        group: true,
        status: true,
        guardianName: true,
        guardianMobile: true,
        studentMobile: true,
        class: { select: { name: true } },
        house: { select: { name: true } },
      },
      orderBy: [{ class: { numericalOrder: "asc" } }, { roll: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.student.count({ where }),
  ]);

  return NextResponse.json({
    data: students.map((student) => ({
      ...student,
      className: student.class.name,
      sectionName: student.house.name,
      class: undefined,
      house: undefined,
    })),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}
