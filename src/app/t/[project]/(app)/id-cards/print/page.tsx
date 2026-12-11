import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { requestOrigin } from "@/lib/exam-documents";
import { idVerifyQuery } from "@/lib/id-verify";
import { qrDataUrl } from "@/lib/qr";

export const metadata = { title: "Print ID cards" };
export const dynamic = "force-dynamic";

type Target = "STUDENT" | "TEACHER" | "STAFF";

type CardPerson = {
  id: string;
  name: string;
  code: string;
  photoUrl: string | null;
  subtitle: string;
};

export default async function IdCardPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ targetType?: string; classId?: string; only?: string }>;
}) {
  const slug = (await params).project;
  const { targetType = "STUDENT", classId = "", only = "" } = await searchParams;
  const target: Target = ["STUDENT", "TEACHER", "STAFF"].includes(targetType)
    ? (targetType as Target)
    : "STUDENT";

  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const onlyIds = only
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  let people: CardPerson[] = [];

  if (target === "STUDENT") {
    const students = await prisma.student.findMany({
      where: {
        projectId: project.id,
        status: "ACTIVE",
        deletedAt: null,
        ...(classId ? { classId } : {}),
        ...(onlyIds.length ? { id: { in: onlyIds } } : {}),
      },
      include: {
        class: { select: { name: true } },
        house: { select: { name: true } },
      },
      orderBy: [{ classId: "asc" }, { roll: "asc" }],
      take: 500,
    });
    people = students.map((student) => ({
      id: student.id,
      name: student.name,
      code: student.code,
      photoUrl: student.photoUrl,
      subtitle: `${student.class.name}${student.house ? ` · ${student.house.name}` : ""} · Roll ${student.roll}`,
    }));
  } else if (target === "TEACHER") {
    const teachers = await prisma.teacher.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(onlyIds.length ? { id: { in: onlyIds } } : {}),
      },
      orderBy: { name: "asc" },
      take: 500,
    });
    people = teachers.map((teacher) => ({
      id: teacher.id,
      name: teacher.name,
      code: teacher.code,
      photoUrl: teacher.photoUrl,
      subtitle: teacher.designation ?? "Teacher",
    }));
  } else {
    const staff = await prisma.staff.findMany({
      where: {
        projectId: project.id,
        deletedAt: null,
        ...(onlyIds.length ? { id: { in: onlyIds } } : {}),
      },
      orderBy: { name: "asc" },
      take: 500,
    });
    people = staff.map((member) => ({
      id: member.id,
      name: member.name,
      code: member.code,
      photoUrl: member.photoUrl,
      subtitle: member.designation ?? "Staff",
    }));
  }

  // A student card carries a signed code to its verification page.
  const qrByPerson = new Map<string, string>();
  if (target === "STUDENT") {
    const origin = await requestOrigin();
    for (const person of people) {
      const query = idVerifyQuery(person.id);
      if (!query) continue;
      const url = await qrDataUrl(`${origin}/t/${project.slug}/portal/verify-id?${query}`, 96);
      if (url) qrByPerson.set(person.id, url);
    }
  }

  const template = await prisma.idCardTemplate.findFirst({
    where: { projectId: project.id, targetType: target, deletedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  const layout = (template?.layout ?? null) as { accentColor?: string; showPhoto?: boolean } | null;
  const accent = layout?.accentColor ?? project.primaryColor ?? "#4f46e5";
  const showPhoto = layout?.showPhoto ?? true;
  const orgName = project.settings?.orgName ?? project.name;
  const logo = project.settings?.logoUrl;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Print ID cards"
          description={`${people.length} card(s) on CR80 (85.6 × 54 mm).`}
          actions={people.length > 0 ? <PrintButton label="Print cards" /> : undefined}
        />
      </div>

      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">No cards to print.</p>
      ) : (
        <div className="flex flex-wrap gap-4 print:gap-2">
          {people.map((person) => (
            <div
              key={person.id}
              className="relative overflow-hidden rounded-xl border border-border bg-white print:border-black"
              style={{ width: "85.6mm", height: "54mm" }}
            >
              {template?.backgroundUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={template.backgroundUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-15"
                />
              ) : null}
              <div
                className="absolute inset-x-0 top-0 h-1.5"
                style={{ backgroundColor: accent }}
              />
              <div className="relative flex h-full gap-3 p-3">
                {showPhoto ? (
                  person.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={person.photoUrl}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-[8px] text-muted-foreground">
                      Photo
                    </span>
                  )
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logo} alt="" className="h-4 w-4 object-contain" />
                    ) : null}
                    <p className="truncate text-[9px] font-bold uppercase tracking-wide">
                      {orgName}
                    </p>
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold">{person.name}</p>
                  <p className="truncate text-[9px] text-gray-700">{person.subtitle}</p>
                  <p className="font-mono text-[8px] text-gray-500">{person.code}</p>
                  <div className="absolute inset-x-0 bottom-2 flex items-end justify-between px-3 text-[7px] text-gray-500">
                    <span>ID card</span>
                    {qrByPerson.get(person.id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrByPerson.get(person.id)}
                        alt="Verify"
                        className="h-10 w-10"
                      />
                    ) : (
                      <span style={{ color: accent }}>· · ·</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
