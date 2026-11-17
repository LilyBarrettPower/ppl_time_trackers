import { cn } from "@/lib/cn";

/**
 * A horizontal bar showing value/max. Turns amber from 80% and red once
 * the value exceeds the max, e.g. a job going over budget.
 */
export function ProgressBar({
  value,
  max,
  label,
  className,
}: {
  value: number;
  max: number;
  /** Read by screen readers, e.g. "Budget used". */
  label: string;
  className?: string;
}) {
  const ratio = max > 0 ? value / max : 0;
  const tone =
    ratio > 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-accent";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className={cn("h-2 overflow-hidden rounded-full bg-subtle", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", tone)}
        style={{ width: `${Math.min(ratio, 1) * 100}%` }}
      />
    </div>
  );
}
