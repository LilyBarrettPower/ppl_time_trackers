import { ProgressBar } from "@/components/ui/progress-bar";
import { formatMoney } from "@/lib/format";
import type { Cents, CurrencyCode } from "@/types/domain";

/** "$2,840.00 of $20,000.00 (14%)" with a bar underneath. */
export function JobBudget({
  usedCents,
  budgetCents,
  currency,
}: {
  usedCents: Cents;
  budgetCents: Cents;
  currency: CurrencyCode;
}) {
  const percent =
    budgetCents > 0 ? Math.round((usedCents / budgetCents) * 100) : 0;
  const over = usedCents > budgetCents;

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between gap-2 text-xs text-muted tabular-nums">
        <span>
          {formatMoney(usedCents, currency)} of{" "}
          {formatMoney(budgetCents, currency)}
        </span>
        <span className={over ? "font-medium text-danger" : undefined}>
          {over ? `${percent}% · over budget` : `${percent}%`}
        </span>
      </div>
      <ProgressBar value={usedCents} max={budgetCents} label="Budget used" />
    </div>
  );
}
