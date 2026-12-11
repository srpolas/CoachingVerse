import type { ReactNode } from "react";
import { Input, Select } from "@/components/ui/input";

export const GENDER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
];

export const RELIGION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ISLAM", label: "Islam" },
  { value: "HINDUISM", label: "Hinduism" },
  { value: "CHRISTIANITY", label: "Christianity" },
  { value: "BUDDHISM", label: "Buddhism" },
  { value: "OTHERS", label: "Others" },
];

const labelClass = "space-y-1 text-xs font-medium text-muted-foreground";

/**
 * Further filters of the exam documents: gender, religion and, where the
 * document is a range of rolls, the first and last roll. Rendered inside the
 * page's filter form.
 */
export function DocumentFilterControls({
  value,
  rolls = false,
  children,
}: {
  value: { gender?: string; religion?: string; startRoll?: string; endRoll?: string };
  /** Adds the start and end roll boxes. */
  rolls?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <label className={labelClass}>
        Gender
        <Select name="gender" defaultValue={value.gender ?? ""} className="w-32">
          <option value="">All</option>
          {GENDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </label>
      <label className={labelClass}>
        Religion
        <Select name="religion" defaultValue={value.religion ?? ""} className="w-36">
          <option value="">All</option>
          {RELIGION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </label>
      {rolls ? (
        <>
          <label className={labelClass}>
            Start roll
            <Input
              name="startRoll"
              type="number"
              min={1}
              defaultValue={value.startRoll ?? ""}
              placeholder="All"
              className="w-24"
            />
          </label>
          <label className={labelClass}>
            End roll
            <Input
              name="endRoll"
              type="number"
              min={1}
              defaultValue={value.endRoll ?? ""}
              placeholder="All"
              className="w-24"
            />
          </label>
        </>
      ) : null}
      {children}
    </>
  );
}
