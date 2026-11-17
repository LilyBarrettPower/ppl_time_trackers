import { describe, expect, it } from "vitest";
import {
  minutesBetween,
  minutesToDays,
  parseDuration,
  parseTimeOfDay,
} from "./time";

describe("parseTimeOfDay", () => {
  it("parses valid 24-hour times", () => {
    expect(parseTimeOfDay("00:00")).toBe(0);
    expect(parseTimeOfDay("09:30")).toBe(570);
    expect(parseTimeOfDay("23:59")).toBe(1439);
  });

  it.each(["24:00", "9:30", "12:60", "noon", ""])("rejects %j", (v) => {
    expect(parseTimeOfDay(v)).toBeNull();
  });
});

describe("minutesBetween", () => {
  it("handles same-day ranges", () => {
    expect(minutesBetween("09:00", "11:30")).toBe(150);
  });

  it("handles work that crosses midnight", () => {
    expect(minutesBetween("22:00", "01:00")).toBe(180);
  });

  it("throws on invalid times", () => {
    expect(() => minutesBetween("9am", "10:00")).toThrow();
  });
});

describe("parseDuration", () => {
  it.each([
    ["1.5", 90],
    ["2", 120],
    [".25", 15],
    ["1:30", 90],
    ["0:45", 45],
    ["90m", 90],
    ["2h", 120],
    ["2h 15m", 135],
    ["2h15m", 135],
    ["1.5h", 90],
    [" 2H 15M ", 135],
  ])("parses %j as %i minutes", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(["", "abc", "1:75", "h", "m", "-1"])("rejects %j", (input) => {
    expect(parseDuration(input)).toBeNull();
  });
});

describe("minutesToDays", () => {
  it("converts using hours per day", () => {
    expect(minutesToDays(480, 8)).toBe(1);
    expect(minutesToDays(360, 8)).toBe(0.75);
    expect(minutesToDays(450, 7.5)).toBe(1);
  });

  it("rejects a non-positive hours per day", () => {
    expect(() => minutesToDays(60, 0)).toThrow();
  });
});
