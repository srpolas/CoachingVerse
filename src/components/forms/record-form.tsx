"use client";

import { useActionState, useRef } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { useActionFormSync } from "@/components/forms/use-action-form-sync";
import { cn } from "@/lib/utils";

export type FormState = { error?: string; success?: string } | null;

export type RecordField = {
  name: string;
  label: string;
  type?:
    | "text"
    | "email"
    | "password"
    | "number"
    | "date"
    | "textarea"
    | "select"
    | "checkbox"
    | "file"
    | "time";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  accept?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string | number | boolean | null;
  step?: string;
  min?: string | number;
  max?: string | number;
  fullWidth?: boolean;
};

export function RecordForm({
  action,
  fields,
  submitLabel = "Save",
  cancelHref,
  hidden,
  intro,
  footer,
  namePrefix,
  clearOnSuccess,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: RecordField[];
  submitLabel?: string;
  cancelHref?: string;
  hidden?: Record<string, string>;
  intro?: React.ReactNode;
  /** Extra controls shown under the fields, e.g. a list with its own inputs. */
  footer?: React.ReactNode;
  /**
   * Posted in front of each field name, e.g. "setting" for `setting.name`;
   * switches may use their own, e.g. `namePrefix={{ text: "setting", checkbox: "bool" }}`.
   */
  namePrefix?: string | { text?: string; checkbox?: string };
  /** Clears the fields after a successful save; create forms clear, edits keep. */
  clearOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    null,
  );
  // React resets the form after the action finishes; put back the values the
  // user typed on a rejected save and keep controlled fields in step with state.
  const formRef = useRef<HTMLFormElement>(null);
  const rememberValues = useActionFormSync(formRef, state, {
    clearOnSuccess: clearOnSuccess ?? !hidden?.id,
  });

  const nameOf = (field: RecordField) => {
    const prefix =
      (typeof namePrefix === "string"
        ? namePrefix
        : (field.type === "checkbox" ? namePrefix?.checkbox : namePrefix?.text)) ?? "";
    return prefix ? `${prefix}.${field.name}` : field.name;
  };

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={rememberValues}
      className="max-w-4xl space-y-5"
    >
      {hidden
        ? Object.entries(hidden).map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))
        : null}
      {intro}
      {state?.error ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </div>
      ) : null}
      {state?.success ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {state.success}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `field-${field.name}`;
          if (field.type === "checkbox") {
            return (
              <div
                key={field.name}
                className={cn(
                  "flex items-center gap-2 self-end pb-2",
                  field.fullWidth && "sm:col-span-2",
                )}
              >
                <input
                  id={id}
                  name={nameOf(field)}
                  type="checkbox"
                  defaultChecked={Boolean(field.defaultValue)}
                  className="h-4 w-4 rounded border-input"
                />
                <label htmlFor={id} className="text-sm font-medium">
                  {field.label}
                </label>
              </div>
            );
          }
          return (
            <Field
              key={field.name}
              label={field.label}
              htmlFor={id}
              hint={field.hint}
              className={cn(field.fullWidth && "sm:col-span-2")}
            >
              {field.type === "textarea" ? (
                <Textarea
                  id={id}
                  name={nameOf(field)}
                  required={field.required}
                  placeholder={field.placeholder}
                  defaultValue={
                    field.defaultValue == null ? "" : String(field.defaultValue)
                  }
                />
              ) : field.type === "file" ? (
                <input
                  id={id}
                  name={nameOf(field)}
                  type="file"
                  accept={field.accept ?? "image/*"}
                  className="block w-full rounded-lg border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1 file:text-sm"
                />
              ) : field.type === "select" ? (
                <Select
                  id={id}
                  name={nameOf(field)}
                  required={field.required}
                  defaultValue={
                    field.defaultValue == null ? "" : String(field.defaultValue)
                  }
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id={id}
                  name={nameOf(field)}
                  type={field.type ?? "text"}
                  required={field.required}
                  placeholder={field.placeholder}
                  step={field.step}
                  min={field.min}
                  max={field.max}
                  defaultValue={
                    field.defaultValue == null
                      ? ""
                      : String(field.defaultValue)
                  }
                />
              )}
            </Field>
          );
        })}
      </div>

      {footer}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {submitLabel}
        </Button>
        {cancelHref ? (
          <Link href={cancelHref}>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
        ) : null}
      </div>
    </form>
  );
}
