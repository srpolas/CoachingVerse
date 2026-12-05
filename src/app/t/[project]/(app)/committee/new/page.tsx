import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveCommitteeMember } from "@/server/actions/people";

export const metadata = { title: "Add committee member" };

export default function NewCommitteePage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add committee member" />
      <RecordForm
        action={saveCommitteeMember}
        cancelHref="/committee"
        submitLabel="Create member"
        fields={[
          { name: "code", label: "Member code", placeholder: "Auto-generated if blank" },
          { name: "name", label: "Full name", required: true },
          { name: "designation", label: "Designation", placeholder: "Chairman" },
          { name: "mobile", label: "Mobile" },
          { name: "email", label: "Email", type: "email" },
          { name: "endDate", label: "End date", type: "date" },
          { name: "photo", label: "Photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
