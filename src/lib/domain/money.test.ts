import { describe, expect, it } from "vitest";
import { centsToInputValue, multiplyRatio, parseMoney } from "./money";

describe("parseMoney", () => {
  it.each([
    ["85", 8500],
    ["85.5", 8550],
    ["85.50", 8550],
    ["0.05", 5],
    ["1,250.00", 125000],
    ["$140", 14000],
    ["  95  ", 9500],
    ["19.99", 1999], // the classic float trap: parseFloat("19.99")*100 = 1998.999…
  ])("parses %j as %i cents", (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1.234", "1.2.3", "$", "1e3"])(
    "rejects %j",
    (input) => {
      expect(parseMoney(input)).toBeNull();
    },
  );
});

describe("centsToInputValue", () => {
  it("formats cents as a plain decimal", () => {
    expect(centsToInputValue(8550)).toBe("85.50");
    expect(centsToInputValue(5)).toBe("0.05");
    expect(centsToInputValue(0)).toBe("0.00");
  });

  it("returns an empty string for null", () => {
    expect(centsToInputValue(null)).toBe("");
  });

  it("round-trips with parseMoney", () => {
    for (const cents of [0, 1, 99, 100, 1999, 123456]) {
      expect(parseMoney(centsToInputValue(cents))).toBe(cents);
    }
  });
});

describe("multiplyRatio", () => {
  it("rounds once at the end", () => {
    expect(multiplyRatio(10000, 90, 60)).toBe(15000); // 1.5h × $100
    expect(multiplyRatio(14000, 45, 60)).toBe(10500); // 0.75h × $140
    expect(multiplyRatio(100, 1, 3)).toBe(33); // 33.33… → 33
    expect(multiplyRatio(100, 2, 3)).toBe(67); // 66.66… → 67
  });

  it("throws on a zero denominator", () => {
    expect(() => multiplyRatio(100, 1, 0)).toThrow();
  });
});
