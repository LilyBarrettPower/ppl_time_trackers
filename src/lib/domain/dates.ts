/**
 * Calendar and time-zone helpers.
 *
 * The server may run in any time zone (Cloudflare runs in UTC), but the
 * business works in its own, e.g. Pacific/Auckland. These helpers turn an
 * exact moment into the business's local date and time, and do calendar
 * maths on "YYYY-MM-DD" strings without time-zone surprises.
 */
import type { ISODate, Minutes, TimeOfDay } from "@/types/domain";

/** The local date and time of an instant in a time zone. */
export function zonedParts(
  instant: Date,
  timeZone: string,
): { date: ISODate; time: TimeOfDay } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)!.value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

/** Today's date in a time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  return zonedParts(now, timeZone).date;
}

// Calendar maths uses UTC internally so no local time zone (or daylight
// saving change) can shift the date.
function toUtc(date: ISODate): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fromUtc(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Monday of the week containing `date` (NZ weeks start on Monday). */
export function startOfWeek(date: ISODate): ISODate {
  const dayOfWeek = toUtc(date).getUTCDay(); // 0 = Sunday … 6 = Saturday
  return addDays(date, -((dayOfWeek + 6) % 7));
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: ISODate): ISODate {
  const d = toUtc(startOfMonth(date));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0); // day 0 of next month = last day of this month
  return fromUtc(d);
}

export const DATE_RANGES = [
  { value: "week", label: "This week" },
  { value: "last-week", label: "Last week" },
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "all", label: "All time" },
] as const;
export type DateRangePreset = (typeof DATE_RANGES)[number]["value"];

/** Inclusive from/to dates for a preset, or null for "all time". */
export function rangeFor(
  preset: DateRangePreset,
  today: ISODate,
): { from: ISODate; to: ISODate } | null {
  switch (preset) {
    case "week": {
      const from = startOfWeek(today);
      return { from, to: addDays(from, 6) };
    }
    case "last-week": {
      const from = addDays(startOfWeek(today), -7);
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "last-month": {
      const lastMonth = addDays(startOfMonth(today), -1);
      return { from: startOfMonth(lastMonth), to: endOfMonth(lastMonth) };
    }
    case "all":
      return null;
  }
}

/** Maximum length of a single entry (matches the time entry schema). */
const MAX_ENTRY_MINUTES = 24 * 60;

/**
 * Whole minutes on a timer. Both moments are truncated to the minute, and
 * a timer stopped within the same minute counts as 1 minute.
 */
export function timerMinutes(startedAt: Date, stoppedAt: Date): Minutes {
  const minute = (d: Date) => Math.floor(d.getTime() / 60_000);
  return Math.max(1, minute(stoppedAt) - minute(startedAt));
}

/**
 * When a timer was really stopped: some time before it was saved, because
 * the description is filled in after pressing Stop. Never before it started.
 */
export function timerStoppedAt(
  startedAt: Date,
  now: Date,
  stoppedMsAgo: number,
): Date {
  return new Date(
    Math.max(startedAt.getTime(), now.getTime() - Math.max(0, stoppedMsAgo)),
  );
}

/**
 * Turn a stopped timer into time entry fields, in the business's time zone.
 *
 * Both moments are truncated to the whole minute first, so the start/end
 * times shown always agree with the duration. Returns null if it ran over 24 hours
 * (most likely someone forgot to stop it), so it can be logged by hand.
 */
export function timerToEntryTimes(
  startedAt: Date,
  stoppedAt: Date,
  timeZone: string,
): {
  date: ISODate;
  startTime: TimeOfDay;
  endTime: TimeOfDay;
  durationMinutes: Minutes;
} | null {
  const MINUTE = 60_000;
  const startMinute = Math.floor(startedAt.getTime() / MINUTE);
  const durationMinutes = timerMinutes(startedAt, stoppedAt);
  if (durationMinutes > MAX_ENTRY_MINUTES) return null;

  const start = zonedParts(new Date(startMinute * MINUTE), timeZone);
  const end = zonedParts(
    new Date((startMinute + durationMinutes) * MINUTE),
    timeZone,
  );
  return {
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    durationMinutes,
  };
}

/** True for a "YYYY-MM-DD" string that is a real calendar date. */
export function isValidIsoDate(value: unknown): value is ISODate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export interface ResolvedRange {
  preset: DateRangePreset | "custom";
  /** Null means unbounded (all time). */
  from: ISODate | null;
  to: ISODate | null;
}

/**
 * Turn untrusted URL parameters into a date range.
 *
 * Valid ?from=…&to=… wins (swapped if back to front); otherwise a known
 * ?range=… preset; otherwise the fallback preset.
 */
export function resolveDateRange(
  params: { range?: unknown; from?: unknown; to?: unknown },
  today: ISODate,
  fallback: DateRangePreset,
): ResolvedRange {
  if (isValidIsoDate(params.from) && isValidIsoDate(params.to)) {
    const [from, to] =
      params.from <= params.to
        ? [params.from, params.to]
        : [params.to, params.from];
    return { preset: "custom", from, to };
  }
  const preset = DATE_RANGES.some((r) => r.value === params.range)
    ? (params.range as DateRangePreset)
    : fallback;
  const range = rangeFor(preset, today);
  return { preset, from: range?.from ?? null, to: range?.to ?? null };
}

/**
 * True for a real IANA time zone name like "Pacific/Auckland".
 * Asking Intl to use it is the reliable test: it throws for unknown zones.
 */
export function isValidTimeZone(zone: string): boolean {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Every time zone the runtime knows, for a picker. */
export function listTimeZones(): string[] {
  return Intl.supportedValuesOf("timeZone");
}
