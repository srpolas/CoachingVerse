import Link from "next/link";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";
import { InvoiceGenerateForm } from "@/components/superadmin/invoice-generate-form";
import { prisma } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { money } from "@/lib/utils";

export const metadata = { title: "Generate invoice" };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ subscriptionId?: string }>;
}) {
  await requirePlatformAdmin();
  const { subscriptionId } = await searchParams;

  const subscriptions = await prisma.subscription.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { name: true } },
      package: true,
    },
  });

  const options = subscriptions.map((sub) => ({
    id: sub.id,
    projectName: sub.project.name,
    packageName: sub.package.name,
    studentQuota: sub.studentQuota,
    teacherQuota: sub.teacherQuota,
    billingCycle: sub.billingCycle,
    basePrice: money(sub.package.basePrice),
    includedStudents: sub.package.includedStudents,
    includedTeachers: sub.package.includedTeachers,
    extraStudentPrice: money(sub.package.extraStudentPrice),
    extraTeacherPrice: money(sub.package.extraTeacherPrice),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Generate invoice"
        description="Create a subscription invoice for the subscription's current billing period."
        actions={
          <Link href="/superadmin/invoices">
            <Button variant="outline">Back to invoices</Button>
          </Link>
        }
      />
      {options.length === 0 ? (
        <EmptyState
          title="No active subscriptions"
          description="Create a project with an active subscription first."
        />
      ) : (
        <InvoiceGenerateForm
          subscriptions={options}
          defaultSubscriptionId={subscriptionId}
        />
      )}
    </div>
  );
}
