import { describe, expect, it } from "vitest";
import {
  addDays,
  endOfMonth,
  isValidIsoDate,
  isValidTimeZone,
  rangeFor,
  resolveDateRange,
  startOfMonth,
  startOfWeek,
  timerStoppedAt,
  timerToEntryTimes,
  todayIn,
  zonedParts,
} from "./dates";

const NZ = "Pacific/Auckland";

describe("zonedParts / todayIn", () => {
  it("converts a UTC instant to New Zealand local date and time", () => {
    // 8pm UTC on the 16th is 9am on the 17th in Auckland (NZDT, UTC+13).
    const instant = new Date("2026-11-16T20:00:00Z");
    expect(zonedParts(instant, NZ)).toEqual({
      date: "2026-11-17",
      time: "09:00",
    });
    expect(todayIn(NZ, instant)).toBe("2026-11-17");
    // …while it's still the 16th in UTC. This is the bug we're avoiding.
    expect(todayIn("UTC", instant)).toBe("2026-11-16");
  });

  it("uses 24-hour time, including midnight as 00", () => {
    expect(zonedParts(new Date("2026-11-16T11:05:00Z"), NZ).time).toBe("00:05");
  });
});

describe("calendar maths", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("finds Monday as the start of the week", () => {
    expect(startOfWeek("2026-11-17")).toBe("2026-11-16"); // Tue → Mon
    expect(startOfWeek("2026-11-16")).toBe("2026-11-16"); // Mon stays
    expect(startOfWeek("2026-11-22")).toBe("2026-11-16"); // Sun → previous Mon
  });

  it("finds the start and end of a month", () => {
    expect(startOfMonth("2026-11-17")).toBe("2026-11-01");
    expect(endOfMonth("2026-11-17")).toBe("2026-11-30");
    expect(endOfMonth("2028-02-10")).toBe("2028-02-29"); // leap year
  });
});

describe("rangeFor", () => {
  const today = "2026-11-17";
  it.each([
    ["week", { from: "2026-11-16", to: "2026-11-22" }],
    ["last-week", { from: "2026-11-09", to: "2026-11-15" }],
    ["month", { from: "2026-11-01", to: "2026-11-30" }],
    ["last-month", { from: "2026-10-01", to: "2026-10-31" }],
  ] as const)("%s", (preset, expected) => {
    expect(rangeFor(preset, today)).toEqual(expected);
  });

  it("returns null for all time", () => {
    expect(rangeFor("all", today)).toBeNull();
  });
});

describe("timerToEntryTimes", () => {
  it("records local date, start/end times and duration", () => {
    expect(
      timerToEntryTimes(
        new Date("2026-11-16T20:00:30Z"), // 09:00:30 NZ
        new Date("2026-11-16T22:30:10Z"), // 11:30:10 NZ
        NZ,
      ),
    ).toEqual({
      date: "2026-11-17",
      startTime: "09:00",
      endTime: "11:30",
      durationMinutes: 150,
    });
  });

  it("keeps times and duration consistent by truncating to the minute", () => {
    // 09:00:50 → 09:02:10 is 80 seconds, but spans minutes 09:00 to 09:02.
    const result = timerToEntryTimes(
      new Date("2026-11-16T20:00:50Z"),
      new Date("2026-11-16T20:02:10Z"),
      NZ,
    )!;
    expect(result).toMatchObject({
      startTime: "09:00",
      endTime: "09:02",
      durationMinutes: 2,
    });
  });

  it("counts a timer stopped within the same minute as 1 minute", () => {
    const result = timerToEntryTimes(
      new Date("2026-11-16T20:00:05Z"),
      new Date("2026-11-16T20:00:20Z"),
      NZ,
    )!;
    expect(result).toMatchObject({
      startTime: "09:00",
      endTime: "09:01",
      durationMinutes: 1,
    });
  });

  it("uses the start date for timers running past midnight", () => {
    const result = timerToEntryTimes(
      new Date("2026-11-17T10:00:00Z"), // 23:00 NZ on the 17th
      new Date("2026-11-17T11:30:00Z"), // 00:30 NZ on the 18th
      NZ,
    )!;
    expect(result).toEqual({
      date: "2026-11-17",
      startTime: "23:00",
      endTime: "00:30",
      durationMinutes: 90,
    });
  });

  it("returns null for timers left running over 24 hours", () => {
    expect(
      timerToEntryTimes(
        new Date("2026-11-16T00:00:00Z"),
        new Date("2026-11-17T00:01:00Z"),
        NZ,
      ),
    ).toBeNull();
  });
});

describe("timerStoppedAt", () => {
  const started = new Date("2026-11-16T20:00:00Z");
  const now = new Date("2026-11-16T21:10:00Z");

  it("leaves out the time spent filling in the description", () => {
    expect(timerStoppedAt(started, now, 10 * 60_000)).toEqual(
      new Date("2026-11-16T21:00:00Z"),
    );
  });

  it("never goes before the start or into the future", () => {
    expect(timerStoppedAt(started, now, 5 * 60 * 60_000)).toEqual(started);
    expect(timerStoppedAt(started, now, -60_000)).toEqual(now);
  });
});

describe("isValidIsoDate", () => {
  it("accepts real dates only", () => {
    expect(isValidIsoDate("2026-11-17")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("17/11/2026")).toBe(false);
    expect(isValidIsoDate(undefined)).toBe(false);
    expect(isValidIsoDate(["2026-11-17"])).toBe(false);
  });
});

describe("resolveDateRange", () => {
  const today = "2026-11-17";

  it("uses valid custom dates", () => {
    expect(
      resolveDateRange(
        { from: "2026-11-02", to: "2026-11-08" },
        today,
        "month",
      ),
    ).toEqual({
      preset: "custom",
      from: "2026-11-02",
      to: "2026-11-08",
    });
  });

  it("swaps custom dates given back to front", () => {
    expect(
      resolveDateRange(
        { from: "2026-11-08", to: "2026-11-02" },
        today,
        "month",
      ),
    ).toMatchObject({
      from: "2026-11-02",
      to: "2026-11-08",
    });
  });

  it("ignores invalid custom dates and falls back to the preset", () => {
    expect(
      resolveDateRange(
        { from: "2026-02-30", to: "2026-03-01", range: "week" },
        today,
        "month",
      ),
    ).toEqual({
      preset: "week",
      from: "2026-11-16",
      to: "2026-11-22",
    });
  });

  it("uses the fallback for unknown or missing presets", () => {
    expect(
      resolveDateRange({ range: "fortnight" }, today, "month").preset,
    ).toBe("month");
    expect(resolveDateRange({}, today, "week").preset).toBe("week");
  });

  it("returns open dates for all time", () => {
    expect(resolveDateRange({ range: "all" }, today, "month")).toEqual({
      preset: "all",
      from: null,
      to: null,
    });
  });
});

describe("isValidTimeZone", () => {
  it("accepts real IANA zones and rejects others", () => {
    expect(isValidTimeZone("Pacific/Auckland")).toBe(true);
    expect(isValidTimeZone("Australia/Sydney")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});
