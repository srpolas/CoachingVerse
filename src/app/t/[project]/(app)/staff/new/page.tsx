import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveStaff } from "@/server/actions/people";

export const metadata = { title: "Add staff" };

export default function NewStaffPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add staff" />
      <RecordForm
        action={saveStaff}
        cancelHref="/staff"
        submitLabel="Create staff record"
        fields={[
          { name: "code", label: "Staff code", placeholder: "Auto-generated if blank" },
          { name: "name", label: "Full name", required: true },
          { name: "designation", label: "Designation" },
          { name: "mobile", label: "Mobile" },
          { name: "email", label: "Email", type: "email" },
          { name: "joinDate", label: "Join date", type: "date" },
          { name: "numericalOrder", label: "Order", type: "number", defaultValue: 0 },
          { name: "address", label: "Address", type: "textarea", fullWidth: true },
          { name: "photo", label: "Photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
