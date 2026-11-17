import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { JobStatus } from "@/types/domain";

const LABEL: Record<JobStatus, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
};

const TONE: Record<JobStatus, BadgeTone> = {
  active: "success",
  on_hold: "warning",
  completed: "neutral",
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <Badge tone={TONE[status]}>{LABEL[status]}</Badge>;
}
