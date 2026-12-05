import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectBySlug } from "@/lib/tenant";

export const dynamic = "force-dynamic";

/**
 * Public (unauthenticated) tenant pages: results, admit card, payslip.
 * Deliberately does not call requireTenantSession — these are reachable by
 * students and guardians without an account.
 */
export default async function PublicLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const orgName = project.settings?.orgName ?? project.name;
  const logo = project.settings?.logoUrl;

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="no-print border-b border-border bg-background">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-10 w-10 rounded-lg object-contain" />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              {orgName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{orgName}</p>
            <p className="text-xs text-muted-foreground">Student self-service</p>
          </div>
          <nav className="ml-auto flex flex-wrap gap-3 text-sm">
            <Link className="hover:underline" href="/portal/admission">
              Admission
            </Link>
            <Link className="hover:underline" href="/portal/results">
              Results
            </Link>
            <Link className="hover:underline" href="/portal/admit-card">
              Admit card
            </Link>
            <Link className="hover:underline" href="/portal/payslip">
              Payslip
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 p-4 lg:p-6">{children}</main>
    </div>
  );
}
