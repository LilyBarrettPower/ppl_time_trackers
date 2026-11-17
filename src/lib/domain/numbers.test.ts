import { describe, expect, it } from "vitest";
import { bpsToInputValue, parseHoursPerDay, parsePercent } from "./numbers";

describe("parsePercent", () => {
  it.each([
    ["15", 1500],
    ["12.5", 1250],
    ["0", 0],
    ["100", 10000],
    ["15%", 1500],
    [" 9.75 ", 975],
  ])("parses %j as %i basis points", (input, expected) => {
    expect(parsePercent(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "100.01", "12.345", "1e2"])(
    "rejects %j",
    (input) => {
      expect(parsePercent(input)).toBeNull();
    },
  );
});

describe("bpsToInputValue", () => {
  it("drops trailing zeros", () => {
    expect(bpsToInputValue(1500)).toBe("15");
    expect(bpsToInputValue(1250)).toBe("12.5");
    expect(bpsToInputValue(975)).toBe("9.75");
  });
});

describe("parseHoursPerDay", () => {
  it.each([
    ["8", 8],
    ["7.5", 7.5],
    ["7.25", 7.25],
    ["1", 1],
    ["24", 24],
  ])("parses %j as %d", (input, expected) => {
    expect(parseHoursPerDay(input)).toBe(expected);
  });

  it.each(["", "0", "0.5", "24.5", "abc", "8.125"])("rejects %j", (input) => {
    expect(parseHoursPerDay(input)).toBeNull();
  });
});
