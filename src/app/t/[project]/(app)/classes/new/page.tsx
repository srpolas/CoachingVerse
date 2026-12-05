import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveClass } from "@/server/actions/academic";

export const metadata = { title: "New class" };

export default function NewClassPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add class" description="Classes group sections, subjects and students." />
      <RecordForm
        action={saveClass}
        cancelHref="/classes"
        submitLabel="Create class"
        fields={[
          { name: "name", label: "Class name", required: true, placeholder: "Class 9" },
          {
            name: "numericalOrder",
            label: "Numerical order",
            type: "number",
            defaultValue: 0,
          },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
