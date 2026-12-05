import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CreditCard,
  FolderKanban,
  GraduationCap,
  ReceiptText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const ROOT = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "lvh.me:3000";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#eef2ff,_#ffffff_55%)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
            C
          </span>
          <div>
            <p className="text-lg font-semibold tracking-tight">CoachingVerse</p>
            <p className="text-xs text-muted-foreground">
              School &amp; coaching management, reimagined
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="http://demo.lvh.me:3000" className="hidden sm:block">
            <Button variant="ghost">Live demo</Button>
          </Link>
          <Link href="/superadmin/login">
            <Button>
              <ShieldCheck className="h-4 w-4" /> SuperAdmin
            </Button>
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 pb-16 pt-10 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Multi-tenant SaaS · Built for Bangladesh schools &amp; coaching centers
              </span>
              <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
                Run every institution.
                <br />
                <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent">
                  Bill every seat.
                </span>
              </h1>
              <p className="max-w-xl text-lg text-slate-600">
                CoachingVerse gives your team a complete academic suite — students,
                exams, marks, attendance and fees — while the platform SuperAdmin
                sells projects by student and teacher seat counts.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/superadmin/login">
                  <Button size="lg">
                    Open SuperAdmin <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href={`http://demo.${ROOT}`}>
                  <Button size="lg" variant="outline">
                    <Building2 className="h-4 w-4" /> Visit demo project
                  </Button>
                </a>
              </div>
              <p className="text-xs text-muted-foreground">
                Demo project: <strong>demo.{ROOT}</strong> · admin@demo.local /
                Admin@12345
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: FolderKanban,
                  title: "Projects & packages",
                  body: "Create isolated projects, assign packages and set student/teacher quotas.",
                },
                {
                  icon: ReceiptText,
                  title: "Seat-based invoicing",
                  body: "Invoices are generated from sold seats with per-unit overage pricing.",
                },
                {
                  icon: GraduationCap,
                  title: "Complete SIS",
                  body: "Students, guardians, sections, subjects, promotions and profile photos.",
                },
                {
                  icon: CalendarCheck,
                  title: "Exams & attendance",
                  body: "Bangladesh grading rules, mark entry, tabulation, admit cards and attendance.",
                },
                {
                  icon: CreditCard,
                  title: "Fee collection",
                  body: "Fee packages, monthly bills, partial payments, waivers and ledgers.",
                },
                {
                  icon: ShieldCheck,
                  title: "Hard quota control",
                  body: "Adding beyond a project's quota is blocked until the SuperAdmin approves an increase.",
                },
              ].map((feature) => (
                <Card key={feature.title} className="p-5">
                  <feature.icon className="h-6 w-6 text-indigo-600" />
                  <h3 className="mt-3 font-semibold">{feature.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{feature.body}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-white/70 py-14">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-center text-2xl font-semibold tracking-tight">
              A platform layer the old system never had
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-muted-foreground">
              Each project is an isolated tenant. The SuperAdmin controls the
              commercial relationship; project admins only see their own school.
            </p>
            <div className="mt-10 grid gap-6 md:grid-cols-4">
              {[
                "Create a project & first admin",
                "Assign package + seat quotas",
                "Generate & record invoices",
                "Tenant runs day-to-day operations",
              ].map((step, index) => (
                <div key={step} className="text-center">
                  <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <p className="mt-3 text-sm font-medium">{step}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground">
        <p>© {new Date().getFullYear()} CoachingVerse. All rights reserved.</p>
        <p>Built with Next.js, PostgreSQL &amp; Prisma.</p>
      </footer>
    </div>
  );
}
