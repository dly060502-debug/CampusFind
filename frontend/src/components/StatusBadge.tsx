import { Sparkles, CircleCheck, CircleAlert, Archive, Ban, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CLAIM_CODE_STATUS_LABEL, CLAIM_STATUS_LABEL, ITEM_STATUS_META } from "@/lib/constants";
import type { ClaimCodeStatus, ClaimStatus, ItemStatus } from "@/types";

const STATUS_ICONS = {
  PENDING: Clock3,
  ACTIVE: Sparkles,
  RESOLVED: CircleCheck,
  EXPIRED: Archive,
  REJECTED: Ban,
};

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const meta = ITEM_STATUS_META[status] ?? { label: status, tone: "neutral" as const };
  const Icon = STATUS_ICONS[status] || CircleAlert;
  return (
    <Badge variant={meta.tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const tone =
    status === "VERIFIED"
      ? "success"
      : status === "LOCKED"
        ? "danger"
        : status === "REJECTED"
          ? "danger"
          : "warning";
  return <Badge variant={tone}>{CLAIM_STATUS_LABEL[status] || status}</Badge>;
}

export function ClaimCodeStatusBadge({ status }: { status: ClaimCodeStatus }) {
  const tone = status === "ISSUED" ? "success" : status === "USED" ? "neutral" : "warning";
  return <Badge variant={tone}>{CLAIM_CODE_STATUS_LABEL[status] || status}</Badge>;
}
