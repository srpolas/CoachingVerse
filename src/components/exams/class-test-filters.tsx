"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

export type NamedOption = { id: string; label: string; classId?: string };
export type SuffixOption = { value: string; classId: string; examId: string };

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Filter bar of the class-test pages: class, the exam the tests are linked
 * to, section and routine name. Each list follows the choice before it;
 * submitting reloads the page with the chosen values.
 */
export function ClassTestFilters({
  classes,
  exams,
  sections,
  suffixes,
  value,
  submitLabel = "Show",
  showSuffix = true,
  children,
}: {
  classes: NamedOption[];
  /** Exams with their class, already limited to the kind the page lists. */
  exams: NamedOption[];
  sections: NamedOption[];
  /** Routine names ("CT-1") with the class and exam they belong to. */
  suffixes: SuffixOption[];
  value: { classId: string; examId: string; houseId: string; suffix: string };
  submitLabel?: string;
  showSuffix?: boolean;
  /** Further controls of the page, rendered inside the form. */
  children?: React.ReactNode;
}) {
  const [classId, setClassId] = useState(value.classId);
  const [examId, setExamId] = useState(value.examId);
  const [houseId, setHouseId] = useState(value.houseId);
  const [suffix, setSuffix] = useState(value.suffix);

  const examsOfClass = exams.filter((exam) => exam.classId === classId);
  const sectionsOfClass = sections.filter((section) => section.classId === classId);
  const suffixesOfExam = suffixes.filter(
    (row) => row.classId === classId && row.examId === examId,
  );

  return (
    <form method="get" className="no-print flex flex-wrap items-end gap-2">
      <label className={labelClass}>
        Class
        <Select
          name="classId"
          value={classId}
          onChange={(event) => {
            const next = event.target.value;
            setClassId(next);
            setExamId(exams.find((exam) => exam.classId === next)?.id ?? "");
            setHouseId("");
            setSuffix("");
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
      <label className={labelClass}>
        Exam
        <Select
          name="examId"
          value={examId}
          onChange={(event) => {
            const next = event.target.value;
            setExamId(next);
            setSuffix("");
            const owner = exams.find((exam) => exam.id === next)?.classId;
            if (owner && owner !== classId) {
              setClassId(owner);
              setHouseId("");
            }
          }}
          className="w-60"
        >
          <option value="">Select an exam</option>
          {examsOfClass.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.label}
            </option>
          ))}
        </Select>
      </label>
      <label className={labelClass}>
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
      {showSuffix ? (
        <label className={labelClass}>
          Routine
          <Select
            name="suffix"
            value={suffix}
            onChange={(event) => setSuffix(event.target.value)}
            className="w-40"
          >
            <option value="">All routines</option>
            {suffixesOfExam.map((row) => (
              <option key={row.value} value={row.value}>
                {row.value}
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
