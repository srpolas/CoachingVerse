import type { RecordField } from "@/components/forms/record-form";
import { toDateInputValue } from "@/lib/utils";

type Initial = Record<string, unknown>;

const str = (value: unknown) => (value == null ? "" : String(value));
const dateStr = (value: unknown) =>
  value instanceof Date ? toDateInputValue(value) : "";

export const GENDER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Not set" },
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
];

export const RELIGION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Not set" },
  { value: "ISLAM", label: "Islam" },
  { value: "HINDUISM", label: "Hinduism" },
  { value: "CHRISTIANITY", label: "Christianity" },
  { value: "BUDDHISM", label: "Buddhism" },
  { value: "OTHERS", label: "Others" },
];

export const BLOOD_GROUP_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Not set" },
  ...[
    "A_POSITIVE",
    "A_NEGATIVE",
    "B_POSITIVE",
    "B_NEGATIVE",
    "AB_POSITIVE",
    "AB_NEGATIVE",
    "O_POSITIVE",
    "O_NEGATIVE",
  ].map((value) => ({
    value,
    label: value.replace("_POSITIVE", "+").replace("_NEGATIVE", "-"),
  })),
];

function addressFields(initial: Initial, prefix: "present" | "permanent"): RecordField[] {
  const cap = prefix === "present" ? "Present" : "Permanent";
  return [
    {
      name: `${prefix}Village`,
      label: `${cap} village`,
      defaultValue: str(initial[`${prefix}Village`]),
    },
    {
      name: `${prefix}Thana`,
      label: `${cap} thana / upazila`,
      defaultValue: str(initial[`${prefix}Thana`]),
    },
    {
      name: `${prefix}District`,
      label: `${cap} district`,
      defaultValue: str(initial[`${prefix}District`]),
    },
  ];
}

/** Teacher form — every field the legacy teacher record captured. */
export function teacherFields(initial: Initial = {}): RecordField[] {
  return [
    {
      name: "code",
      label: "Teacher code",
      placeholder: "Auto-generated if blank — this is the portal username",
      defaultValue: str(initial.code),
    },
    { name: "name", label: "Full name (English)", required: true, defaultValue: str(initial.name) },
    { name: "nameBangla", label: "Full name (Bangla)", defaultValue: str(initial.nameBangla) },
    { name: "fatherName", label: "Father's name", defaultValue: str(initial.fatherName) },
    { name: "motherName", label: "Mother's name", defaultValue: str(initial.motherName) },
    {
      name: "mobile",
      label: "Mobile",
      hint: "Initial portal password for new teachers.",
      defaultValue: str(initial.mobile),
    },
    { name: "email", label: "Email", type: "email", defaultValue: str(initial.email) },
    {
      name: "gender",
      label: "Gender",
      type: "select",
      options: GENDER_OPTIONS,
      defaultValue: str(initial.gender),
    },
    { name: "dob", label: "Date of birth", type: "date", defaultValue: dateStr(initial.dob) },
    {
      name: "religion",
      label: "Religion",
      type: "select",
      options: RELIGION_OPTIONS,
      defaultValue: str(initial.religion),
    },
    {
      name: "bloodGroup",
      label: "Blood group",
      type: "select",
      options: BLOOD_GROUP_OPTIONS,
      defaultValue: str(initial.bloodGroup),
    },
    { name: "nid", label: "NID", defaultValue: str(initial.nid) },
    {
      name: "designation",
      label: "Designation",
      placeholder: "Assistant Teacher",
      defaultValue: str(initial.designation),
    },
    { name: "department", label: "Department", defaultValue: str(initial.department) },
    { name: "joinDate", label: "Join date", type: "date", defaultValue: dateStr(initial.joinDate) },
    { name: "punchCode", label: "Punch code", placeholder: "Biometric machine code", defaultValue: str(initial.punchCode) },
    ...addressFields(initial, "present"),
    {
      name: "sameAsPresent",
      label: "Permanent address same as present",
      type: "checkbox",
    },
    ...addressFields(initial, "permanent"),
    { name: "photo", label: "Photo", type: "file" },
    {
      name: "status",
      label: "Active",
      type: "checkbox",
      defaultValue: initial.status === undefined ? true : Boolean(initial.status),
    },
    {
      name: "numericalOrder",
      label: "Order",
      type: "number",
      defaultValue: Number(initial.numericalOrder ?? 0),
    },
  ];
}

/** Staff form — every field the legacy staff record captured. */
export function staffFields(initial: Initial = {}): RecordField[] {
  return [
    {
      name: "code",
      label: "Staff code",
      placeholder: "Auto-generated if blank",
      defaultValue: str(initial.code),
    },
    { name: "name", label: "Full name (English)", required: true, defaultValue: str(initial.name) },
    { name: "nameBangla", label: "Full name (Bangla)", defaultValue: str(initial.nameBangla) },
    { name: "fatherName", label: "Father's name", defaultValue: str(initial.fatherName) },
    { name: "motherName", label: "Mother's name", defaultValue: str(initial.motherName) },
    { name: "mobile", label: "Mobile", defaultValue: str(initial.mobile) },
    { name: "email", label: "Email", type: "email", defaultValue: str(initial.email) },
    {
      name: "gender",
      label: "Gender",
      type: "select",
      options: GENDER_OPTIONS,
      defaultValue: str(initial.gender),
    },
    { name: "dob", label: "Date of birth", type: "date", defaultValue: dateStr(initial.dob) },
    {
      name: "religion",
      label: "Religion",
      type: "select",
      options: RELIGION_OPTIONS,
      defaultValue: str(initial.religion),
    },
    {
      name: "bloodGroup",
      label: "Blood group",
      type: "select",
      options: BLOOD_GROUP_OPTIONS,
      defaultValue: str(initial.bloodGroup),
    },
    { name: "nid", label: "NID", defaultValue: str(initial.nid) },
    { name: "designation", label: "Designation", defaultValue: str(initial.designation) },
    {
      name: "previousInstituteName",
      label: "Previous institute",
      defaultValue: str(initial.previousInstituteName),
    },
    { name: "joinDate", label: "Join date", type: "date", defaultValue: dateStr(initial.joinDate) },
    { name: "punchCode", label: "Punch code", defaultValue: str(initial.punchCode) },
    ...addressFields(initial, "present"),
    {
      name: "sameAsPresent",
      label: "Permanent address same as present",
      type: "checkbox",
    },
    ...addressFields(initial, "permanent"),
    { name: "photo", label: "Photo", type: "file" },
    {
      name: "status",
      label: "Active",
      type: "checkbox",
      defaultValue: initial.status === undefined ? true : Boolean(initial.status),
    },
    {
      name: "numericalOrder",
      label: "Order",
      type: "number",
      defaultValue: Number(initial.numericalOrder ?? 0),
    },
  ];
}
