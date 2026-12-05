import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveTeacher } from "@/server/actions/people";
import { teacherFields } from "@/lib/people-forms";

export const metadata = { title: "Add teacher" };

export default function NewTeacherPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Add teacher"
        description="Teacher quota is enforced on create. The teacher gets a portal account: username = teacher code, initial password = mobile number."
      />
      <RecordForm
        action={saveTeacher}
        cancelHref="/teachers"
        submitLabel="Create teacher"
        fields={teacherFields()}
      />
    </div>
  );
}
