import { PageHeader } from "@/components/ui/layout";
import { PackageForm } from "@/components/superadmin/package-form";

export const metadata = { title: "New package" };

export default function NewPackagePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Create package"
        description="Define included seats and overage pricing. Projects subscribe with explicit quotas."
      />
      <PackageForm />
    </div>
  );
}
