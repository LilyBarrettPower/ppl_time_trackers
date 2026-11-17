import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { BillingType } from "@/types/domain";

const LABEL: Record<BillingType, string> = {
  hourly: "Hourly",
  day: "Day rate",
  fixed: "Fixed",
};

const TONE: Record<BillingType, BadgeTone> = {
  hourly: "accent",
  day: "warning",
  fixed: "neutral",
};

export function BillingTypeBadge({ type }: { type: BillingType }) {
  return <Badge tone={TONE[type]}>{LABEL[type]}</Badge>;
}
