import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getPlatformSession } from "@/lib/auth/guards";
import { PlatformLoginForm } from "./login-form";

export const metadata = { title: "SuperAdmin sign in" };

export default async function PlatformLoginPage() {
  const session = await getPlatformSession();
  if (session) redirect("/superadmin");

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_left,_#e0e7ff,_#f8fafc_60%)] px-4">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              CoachingVerse SuperAdmin
            </h1>
            <p className="text-sm text-muted-foreground">
              Platform control plane
            </p>
          </div>
        </div>
        <PlatformLoginForm showDemo={process.env.NODE_ENV !== "production"} />
      </div>
    </div>
  );
}
