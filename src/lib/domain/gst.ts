import type { BasisPoints, Cents, Client, Organisation } from "@/types/domain";
import { multiplyRatio } from "./money";

/** Basis points in 100%. 1500 bps / 10000 = 15%. */
const BPS_PER_WHOLE = 10_000;

/**
 * GST is charged only if the business is GST registered AND the client
 * isn't zero-rated (e.g. an overseas customer).
 */
export function gstApplies(
  organisation: Pick<Organisation, "gstRegistered">,
  client: Pick<Client, "gstApplies">,
): boolean {
  return organisation.gstRegistered && client.gstApplies;
}

/** GST on an amount, rounded to the nearest cent. */
export function calculateGst(amountCents: Cents, rateBps: BasisPoints): Cents {
  return multiplyRatio(amountCents, rateBps, BPS_PER_WHOLE);
}

export interface GstTotals {
  /** Excl. GST. */
  subtotalCents: Cents;
  gstCents: Cents;
  /** Incl. GST. */
  totalCents: Cents;
  /** The rate actually applied: 0 when GST doesn't apply. */
  gstRateBps: BasisPoints;
}

/**
 * Build the excl. / GST / incl. totals for a subtotal.
 *
 * GST is calculated ONCE on the subtotal, not per line. Rounding each
 * line's GST and then adding them up can drift a few cents from the
 * correct figure.
 */
export function calculateTotals(
  subtotalCents: Cents,
  options: { applies: boolean; rateBps: BasisPoints },
): GstTotals {
  const gstRateBps = options.applies ? options.rateBps : 0;
  const gstCents = calculateGst(subtotalCents, gstRateBps);
  return {
    subtotalCents,
    gstCents,
    totalCents: subtotalCents + gstCents,
    gstRateBps,
  };
}

/**
 * Combine totals that were each calculated separately (e.g. one per client
 * in a report, where some clients are zero-rated). Their GST is added
 * rather than recalculated, so the combined figure matches the parts.
 */
export function sumTotals(
  list: readonly GstTotals[],
): Omit<GstTotals, "gstRateBps"> {
  return list.reduce(
    (acc, t) => ({
      subtotalCents: acc.subtotalCents + t.subtotalCents,
      gstCents: acc.gstCents + t.gstCents,
      totalCents: acc.totalCents + t.totalCents,
    }),
    { subtotalCents: 0, gstCents: 0, totalCents: 0 },
  );
}
