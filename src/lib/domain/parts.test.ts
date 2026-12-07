import { describe, expect, it } from "vitest";
import { parseQuantity } from "./numbers";
import { excludingGst, partFigures, totalParts } from "./parts";

const part = (over = {}) => ({
  quantity: 1,
  costCents: 0,
  costIncludesGst: false,
  sellCents: 0,
  sellIncludesGst: false,
  gstRateBps: 1500,
  ...over,
});

describe("excludingGst", () => {
  it("takes 15% GST out of an incl. price", () => {
    expect(excludingGst(1150, true, 1500)).toBe(1000);
    expect(excludingGst(1000, true, 1500)).toBe(870); // $8.6957 → $8.70
  });

  it("leaves excl. prices, and a 0% rate, alone", () => {
    expect(excludingGst(1150, false, 1500)).toBe(1150);
    expect(excludingGst(1150, true, 0)).toBe(1150);
  });
});

describe("partFigures", () => {
  it("is all $0.00 when nothing's filled in", () => {
    expect(partFigures(part())).toEqual({
      costCents: 0,
      sellCents: 0,
      profitCents: 0,
      marginBps: null,
    });
  });

  it("works out profit and margin per quantity, excl. GST", () => {
    // Cost $30 excl, sell $45 excl, ×2: profit $30, margin 33.33%.
    expect(
      partFigures(part({ quantity: 2, costCents: 3000, sellCents: 4500 })),
    ).toEqual({
      costCents: 6000,
      sellCents: 9000,
      profitCents: 3000,
      marginBps: 3333,
    });
  });

  it("compares a cost incl. GST with a sell price excl. GST fairly", () => {
    // Cost $34.50 incl = $30 excl; sell $45 excl.
    expect(
      partFigures(
        part({ costCents: 3450, costIncludesGst: true, sellCents: 4500 }),
      ),
    ).toMatchObject({ costCents: 3000, profitCents: 1500 });
  });

  it("handles fractional quantities and selling at a loss", () => {
    expect(
      partFigures(part({ quantity: 2.5, costCents: 1000, sellCents: 800 })),
    ).toEqual({
      costCents: 2500,
      sellCents: 2000,
      profitCents: -500,
      marginBps: -2500,
    });
  });
});

describe("totalParts", () => {
  it("adds up the job's parts", () => {
    expect(
      totalParts([
        part({ costCents: 3000, sellCents: 4500 }),
        part({ quantity: 2, costCents: 500, sellCents: 1000 }),
      ]),
    ).toEqual({
      costCents: 4000,
      sellCents: 6500,
      profitCents: 2500,
      marginBps: 3846,
    });
    expect(totalParts([])).toMatchObject({ profitCents: 0, marginBps: null });
  });
});

describe("parseQuantity", () => {
  it("accepts positive numbers with up to 2 decimals", () => {
    expect(parseQuantity("3")).toBe(3);
    expect(parseQuantity(" 2.5 ")).toBe(2.5);
    expect(parseQuantity("0.25")).toBe(0.25);
  });

  it("refuses zero, negatives, too many decimals and huge numbers", () => {
    for (const bad of ["0", "-1", "1.234", "abc", "", "1000001"]) {
      expect(parseQuantity(bad)).toBeNull();
    }
  });
});
