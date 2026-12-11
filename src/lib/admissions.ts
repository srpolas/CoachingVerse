export type AdmissionField = {
  key: string;
  label: string;
  type: string;
  required: boolean;
};

/** Parses "Label|type|required" lines into a field list for a dynamic form. */
export function parseFormFields(raw: string): AdmissionField[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = "", type = "text", required = "optional"] = line
        .split("|")
        .map((part) => part.trim());
      const key = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
      return {
        key,
        label,
        type,
        required: required.toLowerCase() === "required",
      };
    })
    .filter((field) => field.key.length > 0);
}

export function readFormConfig(config: unknown): AdmissionField[] {
  const value = config as { fields?: AdmissionField[] } | null;
  return Array.isArray(value?.fields) ? value.fields : [];
}

/** Inverse of parseFormFields, used to prefill the form editor. */
export function fieldsToRaw(config: unknown): string {
  return readFormConfig(config)
    .map(
      (field) =>
        `${field.label}|${field.type}|${field.required ? "required" : "optional"}`,
    )
    .join("\n");
}

/**
 * Finds the roll an applicant asked for, when the campaign's form has a roll
 * field. Used to enforce the campaign's roll check on a public submission.
 */
export function applicantRoll(answers: Record<string, string>): number | null {
  for (const key of ["roll", "admissionRoll", "classRoll"]) {
    const value = Number(answers[key]);
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

/** The message shown when a roll an applicant asked for is taken. */
export function rollTakenMessage(roll: number, className: string): string {
  return `Roll ${roll} is already taken in ${className}. Choose another roll.`;
}
