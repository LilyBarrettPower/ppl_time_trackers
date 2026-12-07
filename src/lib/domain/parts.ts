/**
 * Parts on a job: cost, sell price and the margin between them.
 *
 * Everything is compared excl. GST (a GST-registered business gets the
 * GST on its costs back and passes on the GST it charges, so neither is
 * profit). Prices typed incl. GST have it taken out first.
 */
import type { BasisPoints, Cents, JobPart } from "@/types/domain";
import { multiplyRatio } from "./money";

/** $11.50 incl. 15% GST → $10.00 excl. Rounded to the cent. */
export function excludingGst(
  cents: Cents,
  includesGst: boolean,
  rateBps: BasisPoints,
): Cents {
  if (!includesGst || rateBps === 0) return cents;
  return multiplyRatio(cents, 10_000, 10_000 + rateBps);
}

export interface PartFigures {
  /** Totals for the quantity, excl. GST. */
  costCents: Cents;
  sellCents: Cents;
  /** Sell minus cost. Negative means selling at a loss. */
  profitCents: Cents;
  /** Profit as a share of the sell price, in basis points (3250 = 32.5%). Null when there's no sell price. */
  marginBps: number | null;
}

type PricedPart = Pick<
  JobPart,
  | "quantity"
  | "costCents"
  | "costIncludesGst"
  | "sellCents"
  | "sellIncludesGst"
  | "gstRateBps"
>;

const marginOf = (profit: Cents, sell: Cents) =>
  sell === 0 ? null : Math.round((profit / sell) * 10_000);

export function partFigures(part: PricedPart): PartFigures {
  const unitCost = excludingGst(
    part.costCents,
    part.costIncludesGst,
    part.gstRateBps,
  );
  const unitSell = excludingGst(
    part.sellCents,
    part.sellIncludesGst,
    part.gstRateBps,
  );
  // Quantity has at most 2 decimals: work in hundredths so it stays exact.
  const hundredths = Math.round(part.quantity * 100);
  const costCents = multiplyRatio(unitCost, hundredths, 100);
  const sellCents = multiplyRatio(unitSell, hundredths, 100);
  const profitCents = sellCents - costCents;
  return {
    costCents,
    sellCents,
    profitCents,
    marginBps: marginOf(profitCents, sellCents),
  };
}

/** All of a job's parts added up. */
export function totalParts(parts: readonly PricedPart[]): PartFigures {
  const sum = parts.map(partFigures).reduce(
    (acc, f) => ({
      costCents: acc.costCents + f.costCents,
      sellCents: acc.sellCents + f.sellCents,
    }),
    { costCents: 0, sellCents: 0 },
  );
  const profitCents = sum.sellCents - sum.costCents;
  return {
    ...sum,
    profitCents,
    marginBps: marginOf(profitCents, sum.sellCents),
  };
}
