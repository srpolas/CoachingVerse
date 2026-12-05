import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { buildTenantNav } from "@/components/layout/tenant-nav";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getProjectBySlug } from "@/lib/tenant";
import {
  getPermissionsForSession,
  requireTenantSession,
} from "@/lib/auth/guards";
import {
  assertSubscriptionActive,
  getQuotaUsage,
  SubscriptionInactiveError,
} from "@/lib/quota";
import { tenantLogout } from "@/server/actions/auth";

export const dynamic = "force-dynamic";

export default async function TenantAppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const session = await requireTenantSession(project);

  try {
    await assertSubscriptionActive(project.id);
  } catch (error) {
    if (error instanceof SubscriptionInactiveError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
          <Card className="w-full max-w-lg p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-semibold">
              {project.settings?.orgName ?? project.name}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              Please contact your CoachingVerse platform administrator to restore
              access.
            </p>
            <form action={tenantLogout} className="mt-6">
              <input type="hidden" name="slug" value={project.slug} />
              <Button type="submit" variant="outline">
                Sign out
              </Button>
            </form>
          </Card>
        </div>
      );
    }
    throw error;
  }

  const permissions = await getPermissionsForSession(session);
  const usage = await getQuotaUsage(project.id);
  const items = buildTenantNav(permissions, session.role);

  return (
    <AppShell
      brand={project.settings?.orgName ?? project.name}
      brandSubtitle={project.name}
      kind="tenant"
      items={items}
      logoutSlug={project.slug}
      quota={{
        students: usage.students,
        studentQuota: usage.studentQuota,
        teachers: usage.teachers,
        teacherQuota: usage.teacherQuota,
      }}
      user={{
        name: session.name,
        email: session.email,
        role: session.role,
      }}
    >
      {children}
    </AppShell>
  );
}
