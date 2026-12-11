"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

export type FilterOption = { id: string; label: string; classId?: string };

const GROUPS: Array<{ value: string; label: string }> = [
  { value: "", label: "All groups" },
  { value: "SCIENCE", label: "Science" },
  { value: "HUMANITIES", label: "Humanities" },
  { value: "BUSINESS_STUDIES", label: "Business studies" },
];

/**
 * Filter bar of the result reports: class, exam, section and group. The
 * exam, section and group lists follow the chosen class. Submitting reloads
 * the page with the chosen values; `extra` carries any other parameter.
 */
export function ReportFilters({
  action = "",
  classes,
  exams,
  sections,
  value,
  extra = {},
  submitLabel = "Show",
  showSection = true,
  showGroup = true,
  children,
}: {
  /** Form target; the current page when empty. */
  action?: string;
  classes: FilterOption[];
  exams: FilterOption[];
  sections: FilterOption[];
  value: { classId: string; examId: string; houseId: string; group: string };
  extra?: Record<string, string>;
  submitLabel?: string;
  showSection?: boolean;
  showGroup?: boolean;
  /** Further controls, such as the report type. */
  children?: React.ReactNode;
}) {
  // A link may carry an exam without its class; the exam then names the class.
  const [classId, setClassId] = useState(
    value.classId || exams.find((exam) => exam.id === value.examId)?.classId || "",
  );
  const [examId, setExamId] = useState(value.examId);
  const [houseId, setHouseId] = useState(value.houseId);

  const examsOfClass = exams.filter((exam) => exam.classId === classId);
  const sectionsOfClass = sections.filter((section) => section.classId === classId);

  return (
    <form
      method="get"
      action={action || undefined}
      className="no-print flex flex-wrap items-end gap-2"
    >
      {Object.entries(extra).map(([key, field]) => (
        <input key={key} type="hidden" name={key} value={field} />
      ))}
      <label className="space-y-1 text-xs font-medium text-muted-foreground">
        Class
        <Select
          name="classId"
          value={classId}
          onChange={(event) => {
            const next = event.target.value;
            setClassId(next);
            // Move to the first exam of the class so one click loads it.
            setExamId(exams.find((exam) => exam.classId === next)?.id ?? "");
            setHouseId("");
          }}
          className="w-36"
        >
          <option value="">Select a class</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="space-y-1 text-xs font-medium text-muted-foreground">
        Exam
        <Select
          name="examId"
          value={examId}
          onChange={(event) => {
            setExamId(event.target.value);
            const owner = exams.find((exam) => exam.id === event.target.value)?.classId;
            if (owner && owner !== classId) {
              setClassId(owner);
              setHouseId("");
            }
          }}
          className="w-64"
        >
          <option value="">Select an exam</option>
          {examsOfClass.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.label}
            </option>
          ))}
        </Select>
      </label>
      {showSection ? (
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Section
          <Select
            name="houseId"
            value={houseId}
            onChange={(event) => setHouseId(event.target.value)}
            className="w-36"
          >
            <option value="">All sections</option>
            {sectionsOfClass.map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {showGroup ? (
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          Group
          <Select name="group" defaultValue={value.group} className="w-40">
            {GROUPS.map((group) => (
              <option key={group.value} value={group.value}>
                {group.label}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {children}
      <Button type="submit" variant="outline">
        {submitLabel}
      </Button>
    </form>
  );
}
