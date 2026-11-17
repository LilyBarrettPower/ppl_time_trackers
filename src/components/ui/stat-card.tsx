import type { ReactNode } from "react";
import { Card } from "./card";

/** A single headline number with a label, e.g. "Billable · $4,250.00". */
export function StatCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label}</p>
        {icon && <span className="text-muted [&>svg]:size-4">{icon}</span>}
      </div>
      {/* tabular-nums: every digit is the same width, so numbers line up */}
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
    </Card>
  );
}
