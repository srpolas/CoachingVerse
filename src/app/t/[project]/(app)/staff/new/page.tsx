import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveStaff } from "@/server/actions/people";
import { staffFields } from "@/lib/people-forms";

export const metadata = { title: "Add staff" };

export default function NewStaffPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add staff" description="Staff quota is enforced on create." />
      <RecordForm
        action={saveStaff}
        cancelHref="/staff"
        submitLabel="Create staff record"
        fields={staffFields()}
      />
    </div>
  );
}
