import type { RecordField } from "@/components/forms/record-form";

export type ExamFormInitial = {
  name: string;
  code: string;
  classId: string;
  category: "MAIN" | "MODEL_TEST";
  startDate: string;
  endDate: string;
  closeDate: string;
  resultSheetName: string | null;
  isVisible: boolean;
  isCombined?: boolean;
};

/**
 * Fields of the exam form, shared by the add and edit pages. The class field
 * is left out when it cannot change (an exam that already has subjects); the
 * page then sends it as a hidden field.
 */
export function examFormFields(
  classes: Array<{ id: string; name: string }>,
  options: {
    category?: "MAIN" | "MODEL_TEST";
    initial?: ExamFormInitial;
    fixedClass?: boolean;
  } = {},
): RecordField[] {
  const { initial, fixedClass } = options;
  const category = initial?.category ?? options.category ?? "MAIN";
  const fields: RecordField[] = [
    {
      name: "name",
      label: "Exam name",
      required: true,
      placeholder: "Half-Yearly Examination 2026",
      defaultValue: initial?.name,
    },
    {
      name: "code",
      label: "Exam code",
      placeholder: "Auto-generated if blank",
      defaultValue: initial?.code,
    },
  ];
  if (!fixedClass) {
    fields.push({
      name: "classId",
      label: "Class",
      type: "select",
      required: true,
      options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
      defaultValue: initial?.classId,
    });
  }
  fields.push(
    {
      name: "category",
      label: "Category",
      type: "select",
      defaultValue: category,
      options: [
        { value: "MAIN", label: "Main exam" },
        { value: "MODEL_TEST", label: "Model test" },
      ],
    },
    {
      name: "startDate",
      label: "Start date",
      type: "date",
      defaultValue: initial?.startDate ?? "",
    },
    {
      name: "endDate",
      label: "End date",
      type: "date",
      defaultValue: initial?.endDate ?? "",
    },
    {
      name: "closeDate",
      label: "Mark entry deadline",
      type: "date",
      defaultValue: initial?.closeDate ?? "",
      hint: "After this date only administrators can enter or change marks.",
    },
    {
      name: "resultSheetName",
      label: "Name on transcripts",
      placeholder: "Leave blank to use the exam name",
      defaultValue: initial?.resultSheetName ?? "",
    },
    {
      name: "isCombined",
      label: "Combined result — add up other exams by weight",
      type: "checkbox",
      defaultValue: initial?.isCombined ?? false,
      hint: "Marks are entered in the added exams; this exam's result is calculated.",
    },
    {
      name: "isVisible",
      label: "Show in lists",
      type: "checkbox",
      defaultValue: initial ? initial.isVisible : true,
    },
  );
  return fields;
}
