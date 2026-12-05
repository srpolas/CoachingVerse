import { AppShell, type NavGroup } from "@/components/layout/app-shell";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PlatformPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePlatformAdmin();
  const pendingRequests = await prisma.quotaRequest.count({
    where: { status: "PENDING" },
  });

  const items: NavGroup[] = [
    {
      label: "Overview",
      items: [{ href: "/superadmin", label: "Dashboard", icon: "dashboard" }],
    },
    {
      label: "Manage",
      items: [
        { href: "/superadmin/projects", label: "Projects", icon: "projects" },
        { href: "/superadmin/packages", label: "Packages", icon: "packages" },
      ],
    },
    {
      label: "Billing",
      items: [
        { href: "/superadmin/invoices", label: "Invoices", icon: "invoices" },
        {
          href: "/superadmin/quota-requests",
          label: "Quota requests",
          icon: "growth",
          badge: pendingRequests,
        },
        { href: "/superadmin/audit", label: "Audit log", icon: "audit" },
      ],
    },
    {
      label: "Settings",
      items: [
        { href: "/superadmin/admins", label: "Platform admins", icon: "shield" },
      ],
    },
  ];

  return (
    <AppShell
      brand="CoachingVerse"
      brandSubtitle="SuperAdmin"
      kind="platform"
      items={items}
      user={{ name: session.name, email: session.email, role: "Super Admin" }}
    >
      {children}
    </AppShell>
  );
}
