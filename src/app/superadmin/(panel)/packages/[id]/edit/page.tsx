import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PackageForm } from "@/components/superadmin/package-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export default async function EditPackagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;
  const pkg = await prisma.package.findUnique({ where: { id } });
  if (!pkg) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${pkg.name}`}
        description="Changing a package affects future invoices only; existing invoices keep their snapshot."
      />
      <PackageForm
        initial={{
          id: pkg.id,
          name: pkg.name,
          description: pkg.description ?? "",
          billingCycle: pkg.billingCycle,
          basePrice: money(pkg.basePrice),
          includedStudents: pkg.includedStudents,
          includedTeachers: pkg.includedTeachers,
          extraStudentPrice: money(pkg.extraStudentPrice),
          extraTeacherPrice: money(pkg.extraTeacherPrice),
          isActive: pkg.isActive,
        }}
      />
    </div>
  );
}
