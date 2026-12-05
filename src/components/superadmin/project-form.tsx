"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2, Sparkles } from "lucide-react";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { createProject, type ActionState } from "@/server/actions/platform";
import { calculateSubscriptionInvoice } from "@/lib/invoices";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type PackageOption = {
  id: string;
  name: string;
  basePrice: number;
  includedStudents: number;
  includedTeachers: number;
  extraStudentPrice: number;
  extraTeacherPrice: number;
  billingCycle: "MONTHLY" | "YEARLY";
};

export function ProjectForm({ packages }: { packages: PackageOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    createProject,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state);
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [students, setStudents] = useState(
    String(packages[0]?.includedStudents ?? 100),
  );
  const [teachers, setTeachers] = useState(
    String(packages[0]?.includedTeachers ?? 10),
  );
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [name, setName] = useState("");

  const selected = packages.find((p) => p.id === packageId);
  const quote = useMemo(() => {
    if (!selected) return null;
    try {
      return calculateSubscriptionInvoice(
        {
          basePrice: selected.basePrice,
          includedStudents: selected.includedStudents,
          includedTeachers: selected.includedTeachers,
          extraStudentPrice: selected.extraStudentPrice,
          extraTeacherPrice: selected.extraTeacherPrice,
        },
        {
          studentQuota: Number(students) || 0,
          teacherQuota: Number(teachers) || 0,
        },
      );
    } catch {
      return null;
    }
  }, [selected, students, teachers]);

  const onNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(
        value
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 32),
      );
    }
  };

  return (
    <form ref={formRef} onSubmit={rememberValues} action={action} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {state?.error ? (
          <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {state.error}
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Project details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Project name" htmlFor="name">
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Rajshahi Model Academy"
                required
              />
            </Field>
            <Field
              label="Slug (subdomain)"
              htmlFor="slug"
              hint={`Tenant URL: ${slug || "your-slug"}.lvh.me:3000`}
            >
              <Input
                id="slug"
                name="slug"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="rajshahi-model"
                required
              />
            </Field>
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue="ACTIVE">
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
              </Select>
            </Field>
            <Field label="Package" htmlFor="packageId">
              <Select
                id="packageId"
                name="packageId"
                value={packageId}
                onChange={(e) => {
                  setPackageId(e.target.value);
                  const pkg = packages.find((p) => p.id === e.target.value);
                  if (pkg) {
                    setStudents(String(pkg.includedStudents));
                    setTeachers(String(pkg.includedTeachers));
                  }
                }}
              >
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} — {formatCurrency(pkg.basePrice)}/{pkg.billingCycle === "MONTHLY" ? "mo" : "yr"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Student quota"
              htmlFor="studentQuota"
              hint={`${selected?.includedStudents ?? 0} included in package`}
            >
              <Input
                id="studentQuota"
                name="studentQuota"
                type="number"
                min={0}
                step={1}
                value={students}
                onChange={(e) => setStudents(e.target.value)}
                required
              />
            </Field>
            <Field
              label="Teacher quota"
              htmlFor="teacherQuota"
              hint={`${selected?.includedTeachers ?? 0} included in package`}
            >
              <Input
                id="teacherQuota"
                name="teacherQuota"
                type="number"
                min={0}
                step={1}
                value={teachers}
                onChange={(e) => setTeachers(e.target.value)}
                required
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Internal notes" htmlFor="notes">
                <Textarea
                  id="notes"
                  name="notes"
                  placeholder="Anything the platform team should know about this project."
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>First project admin</CardTitle>
            <p className="text-sm text-muted-foreground">
              This account signs in at the project subdomain and can create more
              users.
            </p>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Admin name" htmlFor="adminName">
              <Input id="adminName" name="adminName" placeholder="Full name" required />
            </Field>
            <Field label="Admin email" htmlFor="adminEmail">
              <Input
                id="adminEmail"
                name="adminEmail"
                type="email"
                placeholder="admin@school.edu"
                required
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Temporary password"
                htmlFor="adminPassword"
                hint="At least 8 characters with a letter and a number."
              >
                <Input
                  id="adminPassword"
                  name="adminPassword"
                  type="text"
                  placeholder="e.g. Welcome@2026"
                  required
                />
              </Field>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="sticky top-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" /> Subscription quote
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {quote ? (
              <>
                {quote.items.map((item) => (
                  <div key={item.kind} className="flex justify-between gap-3 text-sm">
                    <div>
                      <p>{item.description}</p>
                      {item.quantity > 1 ? (
                        <p className="text-xs text-muted-foreground">
                          {item.quantity} × {formatCurrency(item.unitPrice)}
                        </p>
                      ) : null}
                    </div>
                    <p className="font-medium">{formatCurrency(item.amount)}</p>
                  </div>
                ))}
                <div className="flex justify-between border-t border-border pt-3 text-sm font-semibold">
                  <span>Per {selected?.billingCycle === "YEARLY" ? "year" : "month"}</span>
                  <span>{formatCurrency(quote.total)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Invoices are issued manually from the project&apos;s billing tab.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Select a package to see pricing.
              </p>
            )}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create project
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
