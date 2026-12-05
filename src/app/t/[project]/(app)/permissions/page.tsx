import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PermissionMatrix, type MatrixRow } from "@/components/settings/permission-matrix";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { defaultPermissions, MODULES } from "@/lib/permissions";

const ROLES = [
  "ADMIN",
  "PRINCIPAL",
  "TEACHER",
  "EXAM_COMMITTEE",
  "OFFICE_CLERK",
  "LIBRARIAN",
  "STUDENT",
] as const;

export const metadata = { title: "Permissions" };

export default async function PermissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<{ role?: string }>;
}) {
  const slug = (await params).project;
  const { role: roleParam = "TEACHER" } = await searchParams;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const role = ROLES.includes(roleParam as (typeof ROLES)[number])
    ? (roleParam as (typeof ROLES)[number])
    : "TEACHER";

  const rows = await prisma.rolePermission.findMany({
    where: { projectId: project.id, role },
  });
  const defaults = defaultPermissions(role);
  const byKey = new Map(rows.map((row) => [row.moduleKey, row]));

  const matrix: MatrixRow[] = MODULES.map((module) => {
    const row = byKey.get(module.key);
    const fallback = defaults[module.key];
    return {
      moduleKey: module.key,
      label: module.label,
      group: module.group,
      canView: row?.canView ?? fallback?.view ?? false,
      canAdd: row?.canAdd ?? fallback?.add ?? false,
      canEdit: row?.canEdit ?? fallback?.edit ?? false,
      canDelete: row?.canDelete ?? fallback?.delete ?? false,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Permissions"
        description="Role-based module access. Changes apply to every user with that role."
      />

      <div className="flex flex-wrap items-center gap-2">
        {ROLES.map((option) => (
          <Link
            key={option}
            href={`/permissions?role=${option}`}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              role === option
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/70"
            }`}
          >
            {option.replace(/_/g, " ")}
          </Link>
        ))}
      </div>

      <PermissionMatrix
        role={role}
        initial={matrix}
        readOnly={role === "ADMIN"}
      />
    </div>
  );
}
