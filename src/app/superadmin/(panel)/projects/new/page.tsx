import { PageHeader } from "@/components/ui/layout";
import { ProjectForm } from "@/components/superadmin/project-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  await requirePlatformAdmin();
  const packages = await prisma.package.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create a project"
        description="Provision a new tenant, its subscription and the first admin account in one step."
      />
      {packages.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Create an active package first, then come back to add a project.
        </p>
      ) : (
        <ProjectForm
          packages={packages.map((pkg) => ({
            id: pkg.id,
            name: pkg.name,
            basePrice: money(pkg.basePrice),
            includedStudents: pkg.includedStudents,
            includedTeachers: pkg.includedTeachers,
            extraStudentPrice: money(pkg.extraStudentPrice),
            extraTeacherPrice: money(pkg.extraTeacherPrice),
            billingCycle: pkg.billingCycle,
          }))}
        />
      )}
    </div>
  );
}
