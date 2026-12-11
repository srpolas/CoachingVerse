"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  FolderKanban,
  Package,
  ReceiptText,
  CreditCard,
  TrendingUp,
  History,
  Users,
  Settings,
  GraduationCap,
  School,
  BookOpen,
  ClipboardList,
  CalendarCheck,
  Wallet,
  FileText,
  UserCog,
  ShieldCheck,
  BarChart3,
  Banknote,
  Library,
  Menu,
  X,
  ChevronDown,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  platformLogout,
  tenantLogout,
} from "@/server/actions/auth";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  packages: Package,
  invoices: ReceiptText,
  payments: CreditCard,
  growth: TrendingUp,
  audit: History,
  users: Users,
  settings: Settings,
  students: GraduationCap,
  teachers: Users,
  classes: School,
  subjects: BookOpen,
  exams: ClipboardList,
  attendance: CalendarCheck,
  fees: Wallet,
  reports: BarChart3,
  userCog: UserCog,
  shield: ShieldCheck,
  money: Banknote,
  library: Library,
  file: FileText,
};

export type NavItem = {
  href: string;
  label: string;
  icon?: keyof typeof ICONS | string;
  badge?: number;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export type ShellUser = {
  name: string;
  email: string;
  role: string;
};

export type QuotaSummary = {
  students: number;
  studentQuota: number;
  teachers: number;
  teacherQuota: number;
};

export function AppShell({
  brand,
  brandSubtitle,
  items,
  user,
  kind,
  quota,
  logoutSlug,
  children,
}: {
  brand: string;
  brandSubtitle?: string;
  items: NavGroup[];
  user: ShellUser;
  kind: "platform" | "tenant";
  quota?: QuotaSummary;
  logoutSlug?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const relativePath = pathname.replace(/^\/t\/[^/]+/, "") || "/";

  const isActive = (href: string) =>
    href === "/"
      ? relativePath === "/"
      : relativePath === href || relativePath.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-muted/40">
      {/* Mobile overlay */}
      {open ? (
        <button
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
            {brand.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{brand}</p>
            {brandSubtitle ? (
              <p className="truncate text-xs text-sidebar-foreground/60">
                {brandSubtitle}
              </p>
            ) : null}
          </div>
          <button
            className="ml-auto rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {items.map((group) => (
            <div key={group.label}>
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon ? ICONS[item.icon] : undefined;
                  const active = isActive(item.href);
                  const hasChildren = false;
                  void hasChildren;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                      )}
                    >
                      {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge && item.badge > 0 ? (
                        <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold uppercase">
              {user.name
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0])
                .join("")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-sidebar-foreground/50">
                {user.role.replace(/_/g, " ")}
              </p>
            </div>
            <form
              action={kind === "platform" ? platformLogout : tenantLogout}
            >
              {kind === "tenant" ? (
                <input type="hidden" name="slug" value={logoutSlug ?? ""} />
              ) : null}
              <button
                type="submit"
                title="Sign out"
                className="rounded-md p-1.5 text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64 print:pl-0">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            {quota ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-muted px-2.5 py-1">
                  Students{" "}
                  <strong className="text-foreground">
                    {quota.students}/{quota.studentQuota}
                  </strong>
                </span>
                <span className="rounded-full bg-muted px-2.5 py-1">
                  Teachers{" "}
                  <strong className="text-foreground">
                    {quota.teachers}/{quota.teacherQuota}
                  </strong>
                </span>
              </div>
            ) : (
              <p className="text-sm font-medium text-muted-foreground">
                Platform administration
              </p>
            )}
          </div>
          <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
            <ShieldCheck className="h-4 w-4" />
            {kind === "platform" ? "SuperAdmin" : "Project panel"}
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl space-y-6 p-4 lg:p-6 print:mx-0 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
