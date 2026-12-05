"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2, LockKeyhole } from "lucide-react";
import { platformLogin, type LoginState } from "@/server/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function PlatformLoginForm({ showDemo }: { showDemo: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    platformLogin,
    null,
  );

  return (
    <form action={action} className="space-y-4">
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {state.error}
        </div>
      ) : null}

      <Field label="Email address" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="superadmin@coachingverse.local"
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
          <LockKeyhole className="h-4 w-4" />
        )}
        Sign in to SuperAdmin
      </Button>

      {showDemo ? (
        <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          Seeded account: <strong>superadmin@coachingverse.local</strong> /{" "}
          <strong>Admin@12345</strong>
        </p>
      ) : null}
    </form>
  );
}
