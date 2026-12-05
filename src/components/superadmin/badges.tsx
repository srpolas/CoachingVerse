import { Badge } from "@/components/ui/card";

export function ProjectStatusBadge({ status }: { status: string }) {
  const tone =
    status === "ACTIVE"
      ? "success"
      : status === "TRIAL"
        ? "info"
        : status === "SUSPENDED"
          ? "danger"
          : "neutral";
  return <Badge tone={tone}>{status}</Badge>;
}

export function InvoiceBadge({ status }: { status: string }) {
  const tone =
    status === "PAID"
      ? "success"
      : status === "PARTIAL"
        ? "warning"
        : status === "OVERDUE"
          ? "danger"
          : status === "DRAFT" || status === "VOID"
            ? "neutral"
            : "info";
  return <Badge tone={tone}>{status}</Badge>;
}

export function RequestStatusBadge({ status }: { status: string }) {
  const tone =
    status === "APPROVED"
      ? "success"
      : status === "REJECTED"
        ? "danger"
        : "warning";
  return <Badge tone={tone}>{status}</Badge>;
}
