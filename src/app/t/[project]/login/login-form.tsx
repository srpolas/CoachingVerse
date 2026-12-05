"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { tenantLogin, type LoginState } from "@/server/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function TenantLoginForm({
  projectSlug,
  showDemo,
}: {
  projectSlug: string;
  showDemo: boolean;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    tenantLogin,
    null,
  );

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="projectSlug" value={projectSlug} />
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {state.error}
        </div>
      ) : null}

      <Field label="Email or ID" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="text"
          autoComplete="username"
          placeholder="admin@your-school.edu or student / teacher ID"
          required
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          required
        />
      </Field>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <LogIn className="h-4 w-4" />
        )}
        Sign in
      </Button>

      {showDemo ? (
        <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          Demo: <strong>admin@demo.local</strong> / <strong>Admin@12345</strong>.
          Students and teachers sign in with their ID; the initial password is
          the guardian (student) or own (teacher) mobile number.
        </p>
      ) : null}
    </form>
  );
}
