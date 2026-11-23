import { describe, expect, it } from "vitest";
import { totalDistance, tripDistance } from "./mileage";

describe("mileage", () => {
  it("works out a trip's distance from the odometer readings", () => {
    expect(tripDistance({ startOdometer: 52_410, endOdometer: 52_448 })).toBe(
      38,
    );
  });

  it("adds up trip distances", () => {
    expect(
      totalDistance([
        { startOdometer: 100, endOdometer: 150 },
        { startOdometer: 150, endOdometer: 175 },
      ]),
    ).toBe(75);
    expect(totalDistance([])).toBe(0);
  });
});
