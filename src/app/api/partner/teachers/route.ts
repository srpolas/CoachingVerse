import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Partner API: read-only teacher directory for integrations.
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
  if (!setting || setting.project.status === "ARCHIVED" || setting.project.status === "SUSPENDED") {
    return NextResponse.json({ error: "Invalid API key." }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? "";
  const designation = params.get("designation") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? 50) || 50));

  const where = {
    projectId: setting.projectId,
    deletedAt: null,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { code: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(designation
      ? { designation: { contains: designation, mode: "insensitive" as const } }
      : {}),
  };

  const [teachers, total] = await Promise.all([
    prisma.teacher.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        designation: true,
        mobile: true,
        email: true,
        status: true,
      },
      orderBy: { name: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.teacher.count({ where }),
  ]);

  return NextResponse.json({
    data: teachers,
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
}
