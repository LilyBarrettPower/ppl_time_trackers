import type { GstTotals } from "@/lib/domain/gst";
import { formatMoney } from "@/lib/format";
import type { BasisPoints, CurrencyCode } from "@/types/domain";
import { cn } from "@/lib/cn";

/** 1500 → "15%" */
function formatRate(bps: BasisPoints) {
  return `${bps / 100}%`;
}

/**
 * The standard money summary used throughout the app:
 *
 *   Subtotal (excl. GST)   $4,250.00
 *   GST (15%)                $637.50
 *   Total (incl. GST)      $4,887.50
 *
 * Accepts totals without a rate (e.g. combined across clients), in which
 * case the GST line has no percentage.
 */
export function GstTotalsTable({
  totals,
  currency = "NZD",
  className,
}: {
  totals: Omit<GstTotals, "gstRateBps"> & { gstRateBps?: BasisPoints };
  currency?: CurrencyCode;
  className?: string;
}) {
  const gstLabel =
    totals.gstRateBps === undefined
      ? "GST"
      : totals.gstRateBps === 0
        ? "GST (zero-rated)"
        : `GST (${formatRate(totals.gstRateBps)})`;

  return (
    <dl className={cn("space-y-2 text-sm tabular-nums", className)}>
      <div className="flex justify-between gap-4">
        <dt className="text-muted">Subtotal (excl. GST)</dt>
        <dd>{formatMoney(totals.subtotalCents, currency)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted">{gstLabel}</dt>
        <dd>{formatMoney(totals.gstCents, currency)}</dd>
      </div>
      <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
        <dt>Total (incl. GST)</dt>
        <dd>{formatMoney(totals.totalCents, currency)}</dd>
      </div>
    </dl>
  );
}
