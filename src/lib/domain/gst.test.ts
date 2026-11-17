import { describe, expect, it } from "vitest";
import { calculateGst, calculateTotals, gstApplies, sumTotals } from "./gst";

describe("gstApplies", () => {
  it("requires the business to be registered AND the client not zero-rated", () => {
    expect(gstApplies({ gstRegistered: true }, { gstApplies: true })).toBe(
      true,
    );
    expect(gstApplies({ gstRegistered: true }, { gstApplies: false })).toBe(
      false,
    );
    expect(gstApplies({ gstRegistered: false }, { gstApplies: true })).toBe(
      false,
    );
  });
});

describe("calculateGst", () => {
  it("calculates 15%", () => {
    expect(calculateGst(10000, 1500)).toBe(1500);
    expect(calculateGst(425000, 1500)).toBe(63750);
  });

  it("rounds half a cent up", () => {
    // $1,912.50 × 15% = $286.875 → $286.88
    expect(calculateGst(191250, 1500)).toBe(28688);
  });
});

describe("calculateTotals", () => {
  it("returns excl., GST and incl. amounts", () => {
    expect(calculateTotals(425000, { applies: true, rateBps: 1500 })).toEqual({
      subtotalCents: 425000,
      gstCents: 63750,
      totalCents: 488750,
      gstRateBps: 1500,
    });
  });

  it("charges no GST when it doesn't apply", () => {
    expect(
      calculateTotals(1_200_000, { applies: false, rateBps: 1500 }),
    ).toEqual({
      subtotalCents: 1_200_000,
      gstCents: 0,
      totalCents: 1_200_000,
      gstRateBps: 0,
    });
  });

  it("calculates GST on the subtotal, not per line", () => {
    // Three lines of $0.10: per-line GST would be 2c + 2c + 2c = 6c (each
    // 1.5c rounded up). On the 30c subtotal it's 4.5c → 5c, which is correct.
    expect(calculateTotals(30, { applies: true, rateBps: 1500 }).gstCents).toBe(
      5,
    );
  });
});

describe("sumTotals", () => {
  it("adds separately calculated totals", () => {
    const gst = calculateTotals(100000, { applies: true, rateBps: 1500 });
    const zeroRated = calculateTotals(50000, { applies: false, rateBps: 1500 });
    expect(sumTotals([gst, zeroRated])).toEqual({
      subtotalCents: 150000,
      gstCents: 15000,
      totalCents: 165000,
    });
  });

  it("returns zeros for an empty list", () => {
    expect(sumTotals([])).toEqual({
      subtotalCents: 0,
      gstCents: 0,
      totalCents: 0,
    });
  });
});
