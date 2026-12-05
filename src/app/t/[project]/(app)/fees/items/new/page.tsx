import { PageHeader } from "@/components/ui/layout";
import { RecordForm } from "@/components/forms/record-form";
import { saveFeeItem } from "@/server/actions/fees";

export const metadata = { title: "Add fee item" };

export default function NewFeeItemPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Add fee item" />
      <RecordForm
        action={saveFeeItem}
        cancelHref="/fees/items"
        submitLabel="Create fee item"
        fields={[
          { name: "name", label: "Item name", required: true, placeholder: "Tuition fee" },
          {
            name: "defaultAmount",
            label: "Default amount",
            type: "number",
            step: "0.01",
            required: true,
            defaultValue: 0,
          },
          { name: "category", label: "Category", placeholder: "Monthly / exam / lab" },
          { name: "order", label: "Order", type: "number", defaultValue: 0 },
          { name: "isActive", label: "Active", type: "checkbox", defaultValue: true },
        ]}
      />
    </div>
  );
}
