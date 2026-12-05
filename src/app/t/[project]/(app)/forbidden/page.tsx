import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { buildTenantNav } from "@/components/layout/tenant-nav";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getProjectBySlug } from "@/lib/tenant";
import {
  getPermissionsForSession,
  requireTenantSession,
} from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export default async function ForbiddenPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return null;

  const session = await requireTenantSession(project);
  const permissions = await getPermissionsForSession(session);

  return (
    <AppShell
      brand={project.settings?.orgName ?? project.name}
      brandSubtitle={project.name}
      kind="tenant"
      items={buildTenantNav(permissions, session.role)}
      logoutSlug={project.slug}
      user={{ name: session.name, email: session.email, role: session.role }}
    >
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <ShieldOff className="h-6 w-6" />
        </span>
        <h1 className="text-xl font-semibold">No access to this page</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Your role does not have permission to view this module. Ask an
          administrator to enable it for your account.
        </p>
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "outline" }), "mt-2")}
        >
          Back to dashboard
        </Link>
      </div>
    </AppShell>
  );
}
