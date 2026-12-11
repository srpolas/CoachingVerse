"use client";

import { useState } from "react";
import { RecordForm } from "@/components/forms/record-form";
import { saveExamSubject } from "@/server/actions/exams";

export type AddableSubject = {
  id: string;
  name: string;
  /** Sum of the subject's converted component totals. */
  fullMark: number;
  /** Sum of the subject's converted pass marks. */
  passMark: number;
};

/**
 * Adds a subject to an exam. The full mark and pass mark are suggested from
 * the subject's components and used when the fields are left blank.
 */
export function AddExamSubjectForm({
  examId,
  subjects,
}: {
  examId: string;
  subjects: AddableSubject[];
}) {
  const [subjectId, setSubjectId] = useState("");
  const selected = subjects.find((subject) => subject.id === subjectId);

  return (
    <div
      onChange={(event) => {
        const target = event.target;
        if (target instanceof HTMLSelectElement && target.name === "subjectId") {
          setSubjectId(target.value);
        }
      }}
    >
      <RecordForm
        action={saveExamSubject}
        submitLabel="Add subject"
        hidden={{ examId }}
        fields={[
          {
            name: "subjectId",
            label: "Subject",
            type: "select",
            required: true,
            options: subjects.map((subject) => ({
              value: subject.id,
              label: subject.name,
            })),
          },
          {
            name: "fullMark",
            label: "Full mark",
            type: "number",
            min: 1,
            placeholder: selected ? String(selected.fullMark) : "From components",
            hint: "Leave blank to use the sum of the components.",
          },
          {
            name: "overallPassMark",
            label: "Overall pass mark",
            type: "number",
            min: 0,
            placeholder: selected ? String(selected.passMark) : "From components",
          },
          {
            name: "passingType",
            label: "Passing type",
            type: "select",
            defaultValue: "OVERALL",
            options: [
              { value: "OVERALL", label: "Overall total" },
              { value: "INDIVIDUAL", label: "Each component" },
            ],
          },
        ]}
      />
    </div>
  );
}
