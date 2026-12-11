import { RecordForm } from "@/components/forms/record-form";
import { RollHint } from "@/components/exams/roll-hint";
import {
  GENDER_OPTIONS,
  RELIGION_OPTIONS,
} from "@/components/exams/document-filter-controls";
import { saveRoomAllocation } from "@/server/actions/exam-documents";
import type { RosterStudent } from "@/lib/exam-sheets";

/** Adds one room allocation to an exam: which rolls sit in which room. */
export function RoomAllocationForm({
  examId,
  sections,
  roster,
}: {
  examId: string;
  sections: Array<{ id: string; name: string }>;
  roster: RosterStudent[];
}) {
  return (
    <RecordForm
      action={saveRoomAllocation}
      submitLabel="Allocate room"
      hidden={{ examId }}
      fields={[
        {
          name: "houseId",
          label: "Section",
          type: "select",
          options: [
            { value: "", label: "All sections" },
            ...sections.map((section) => ({ value: section.id, label: section.name })),
          ],
        },
        {
          name: "gender",
          label: "Gender",
          type: "select",
          options: [{ value: "", label: "All" }, ...GENDER_OPTIONS],
        },
        {
          name: "religion",
          label: "Religion",
          type: "select",
          options: [{ value: "", label: "All" }, ...RELIGION_OPTIONS],
        },
        {
          name: "rollRange",
          label: "Roll range",
          placeholder: "1-30",
          required: true,
          hint: "Such as 1-30, 7 or 1-30, 45",
        },
        { name: "roomNo", label: "Room", placeholder: "101", required: true },
      ]}
      footer={<RollHint roster={roster} />}
    />
  );
}
