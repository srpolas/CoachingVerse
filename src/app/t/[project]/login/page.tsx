import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { School } from "lucide-react";
import { getProjectBySlug, slugFromHost } from "@/lib/tenant";
import { getTenantSession } from "@/lib/auth/guards";
import { TenantLoginForm } from "./login-form";

export default async function TenantLoginPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const session = await getTenantSession();
  if (session?.projectId === project.id) {
    const host = (await headers()).get("host") ?? "";
    redirect(slugFromHost(host) === project.slug ? "/" : `/t/${project.slug}`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_right,_#e0e7ff,_#f8fafc_60%)] px-4">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mb-6 space-y-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <School className="h-5 w-5" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">
            {project.settings?.orgName ?? project.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Staff &amp; student sign-in
          </p>
        </div>
        <TenantLoginForm
          projectSlug={project.slug}
          showDemo={process.env.NODE_ENV !== "production"}
        />
      </div>
    </div>
  );
}
