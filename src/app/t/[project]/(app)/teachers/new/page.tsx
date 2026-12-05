import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveTeacher } from "@/server/actions/people";

export const metadata = { title: "Add teacher" };

export default function NewTeacherPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add teacher" description="Teacher quota is enforced on create." />
      <RecordForm
        action={saveTeacher}
        cancelHref="/teachers"
        submitLabel="Create teacher"
        fields={[
          { name: "code", label: "Teacher code", placeholder: "Auto-generated if blank" },
          { name: "name", label: "Full name", required: true },
          { name: "designation", label: "Designation", placeholder: "Assistant Teacher" },
          { name: "mobile", label: "Mobile" },
          { name: "email", label: "Email", type: "email" },
          { name: "joinDate", label: "Join date", type: "date" },
          { name: "punchCode", label: "Punch code", placeholder: "Biometric machine code" },
          { name: "numericalOrder", label: "Order", type: "number", defaultValue: 0 },
          { name: "address", label: "Address", type: "textarea", fullWidth: true },
          { name: "photo", label: "Photo", type: "file" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
