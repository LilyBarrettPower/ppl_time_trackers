import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatDays,
  formatDuration,
  formatHours,
  formatKm,
  formatMoney,
  formatPercentBps,
  formatRate,
} from "./format";

describe("formatMoney", () => {
  it("formats NZD cents as dollars", () => {
    expect(formatMoney(8550)).toBe("$85.50");
    expect(formatMoney(1_200_000)).toBe("$12,000.00");
    expect(formatMoney(0)).toBe("$0.00");
  });

  it("marks other currencies so they aren't mistaken for NZD", () => {
    expect(formatMoney(8550, "USD")).toBe("US$85.50");
  });
});

describe("formatRate", () => {
  it("adds the right suffix for each billing type", () => {
    expect(formatRate(14000, "hourly")).toBe("$140.00/hr");
    expect(formatRate(85000, "day")).toBe("$850.00/day");
    expect(formatRate(1_200_000, "fixed")).toBe("$12,000.00 fixed");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0m"],
    [45, "45m"],
    [60, "1h"],
    [135, "2h 15m"],
    [600, "10h"],
  ])("%i minutes → %j", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe("formatHours", () => {
  it("shows decimal hours with up to 2 decimal places", () => {
    expect(formatHours(135)).toBe("2.25");
    expect(formatHours(120)).toBe("2");
    expect(formatHours(10)).toBe("0.17");
  });
});

describe("formatDays", () => {
  it("pluralises correctly", () => {
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(0.75)).toBe("0.75 days");
    expect(formatDays(2)).toBe("2 days");
  });
});

describe("formatDate", () => {
  it("shows the same calendar day regardless of the machine's timezone", () => {
    const formatted = formatDate("2026-11-17");
    expect(formatted).toMatch(/Tue/);
    expect(formatted).toMatch(/17/);
    expect(formatted).toMatch(/Nov/);
    expect(formatted).toMatch(/2026/);
  });
});

describe("formatKm", () => {
  it("shows whole kilometres with separators", () => {
    expect(formatKm(52448)).toBe("52,448 km");
    expect(formatKm(6999.6)).toBe("7,000 km");
  });
});

describe("formatDateTime", () => {
  it("shows the moment in the business's time zone", () => {
    // 19:15 UTC on the 23rd is 8:15 am on the 24th in Auckland (NZDT).
    const text = formatDateTime("2026-11-23T19:15:00Z", "Pacific/Auckland");
    expect(text).toContain("24");
    expect(text).toMatch(/8:15/);
  });
});

describe("formatPercentBps", () => {
  it("shows a percentage to one decimal place", () => {
    expect(formatPercentBps(3250)).toBe("32.5%");
    expect(formatPercentBps(3333)).toBe("33.3%");
    expect(formatPercentBps(-2500)).toBe("-25%");
    expect(formatPercentBps(0)).toBe("0%");
  });
});
