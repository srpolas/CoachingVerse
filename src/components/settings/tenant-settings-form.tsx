import type { ReactNode } from "react";
import { RecordForm, type RecordField } from "@/components/forms/record-form";
import { saveTenantSettings } from "@/server/actions/tenant-settings";

/**
 * A form for one group of institution settings. Each field is kept under
 * `<group>.<name>` in the institution's settings, e.g. "classTest.carryPercent";
 * switches are saved as "true" or "false".
 */
export function TenantSettingsForm({
  group,
  fields,
  submitLabel = "Save settings",
  intro,
}: {
  /** Setting group; lowercase letters and digits, e.g. "classTest". */
  group: string;
  fields: RecordField[];
  submitLabel?: string;
  intro?: ReactNode;
}) {
  const keyOf = (field: RecordField) => `${group}.${field.name}`;
  const textKeys = fields.filter((field) => field.type !== "checkbox").map(keyOf);
  const boolKeys = fields.filter((field) => field.type === "checkbox").map(keyOf);

  return (
    <RecordForm
      action={saveTenantSettings}
      submitLabel={submitLabel}
      namePrefix={{ text: "setting", checkbox: "bool" }}
      clearOnSuccess={false}
      hidden={{
        keys: textKeys.join(","),
        boolKeys: boolKeys.join(","),
        returnPath: "/settings",
        section: group,
      }}
      fields={fields}
      intro={intro}
    />
  );
}
