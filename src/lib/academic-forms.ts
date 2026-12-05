import type { RecordField } from "@/components/forms/record-form";
import { CLASS_TYPE_OPTIONS } from "@/lib/academic";

export type ClassFormInitial = {
  name: string;
  classType: string;
  numericalOrder: number;
  autoAttendance: boolean;
  idCardFileName: string | null;
  status: boolean;
};

/** Fields of the class form, shared by the add and edit pages. */
export function classFormFields(initial?: ClassFormInitial): RecordField[] {
  return [
    {
      name: "name",
      label: "Class name",
      required: true,
      placeholder: "Class 9",
      defaultValue: initial?.name,
    },
    {
      name: "classType",
      label: "Class type",
      type: "select",
      defaultValue: initial?.classType ?? "NOT_ASSIGN",
      options: CLASS_TYPE_OPTIONS,
    },
    {
      name: "numericalOrder",
      label: "Numerical number",
      type: "number",
      required: true,
      defaultValue: initial?.numericalOrder ?? 1,
      hint: "Lower numbers are listed first.",
    },
    {
      name: "autoAttendance",
      label: "Auto attendance",
      type: "checkbox",
      defaultValue: initial?.autoAttendance ?? false,
    },
    {
      name: "idCardFileName",
      label: "ID card file name",
      placeholder: "Optional",
      defaultValue: initial?.idCardFileName,
    },
    {
      name: "status",
      label: "Active",
      type: "checkbox",
      defaultValue: initial?.status ?? true,
    },
  ];
}

export type HouseFormInitial = {
  classId: string;
  code: string | null;
  name: string;
  nickName: string | null;
  teacherId: string | null;
  shift: string;
  order: number;
  status: boolean;
};

/** Fields of the section form, shared by the add and edit pages. */
export function houseFormFields(
  initial: HouseFormInitial,
  options: {
    classes: Array<{ id: string; name: string }>;
    teachers: Array<{ id: string; name: string; code: string }>;
    /** True on the add page: the code may be left blank and is generated. */
    generateCode?: boolean;
  },
): RecordField[] {
  return [
    {
      name: "classId",
      label: "Class",
      type: "select",
      required: true,
      defaultValue: initial.classId,
      options: options.classes.map((cls) => ({ value: cls.id, label: cls.name })),
    },
    {
      name: "code",
      label: "Section code",
      required: !options.generateCode,
      placeholder: options.generateCode ? "Blank = automatic" : undefined,
      defaultValue: initial.code ?? "",
      hint: options.generateCode
        ? "Leave blank to generate the next free code."
        : undefined,
    },
    {
      name: "name",
      label: "Section name",
      required: true,
      placeholder: "Section A",
      defaultValue: initial.name,
    },
    {
      name: "nickName",
      label: "Nick name",
      placeholder: "Optional",
      defaultValue: initial.nickName ?? "",
    },
    {
      name: "teacherId",
      label: "In-charge",
      type: "select",
      defaultValue: initial.teacherId ?? "",
      options: [
        { value: "", label: "Not assigned" },
        ...options.teachers.map((teacher) => ({
          value: teacher.id,
          label: `${teacher.name} (${teacher.code})`,
        })),
      ],
    },
    {
      name: "shift",
      label: "Shift",
      type: "select",
      defaultValue: initial.shift || "DAY",
      options: [
        { value: "MORNING", label: "Morning" },
        { value: "DAY", label: "Day" },
        { value: "EVENING", label: "Evening" },
      ],
    },
    {
      name: "order",
      label: "Numerical number",
      type: "number",
      defaultValue: initial.order,
      hint: "Lower numbers are listed first.",
    },
    {
      name: "status",
      label: "Active",
      type: "checkbox",
      defaultValue: initial.status,
    },
  ];
}
