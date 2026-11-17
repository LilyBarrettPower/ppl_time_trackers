import type { Minutes, TimeOfDay } from "@/types/domain";

const MINUTES_PER_DAY = 24 * 60;

/** "09:30" → 570 (minutes since midnight). Returns null if invalid. */
export function parseTimeOfDay(value: TimeOfDay): Minutes | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Minutes from start to end. If end is earlier than start, the work is
 * assumed to cross midnight (e.g. 22:00 → 01:00 = 180 minutes).
 */
export function minutesBetween(start: TimeOfDay, end: TimeOfDay): Minutes {
  const s = parseTimeOfDay(start);
  const e = parseTimeOfDay(end);
  if (s === null || e === null) {
    throw new Error(`minutesBetween: invalid time "${start}" or "${end}"`);
  }
  return e >= s ? e - s : e + MINUTES_PER_DAY - s;
}

/**
 * Parse a duration typed by a person into whole minutes.
 *
 * Accepts:
 *   "1.5"  → 90    (decimal hours)
 *   "1:30" → 90    (hours:minutes)
 *   "90m"  → 90
 *   "2h"   → 120
 *   "2h 15m" or "2h15m" → 135
 *
 * Returns null if the text isn't recognised.
 */
export function parseDuration(input: string): Minutes | null {
  const value = input.trim().toLowerCase();
  if (value === "") return null;

  // Decimal hours: "1", "1.5", ".25"
  if (/^\d*\.?\d+$/.test(value)) {
    return Math.round(Number(value) * 60);
  }

  // Hours and minutes: "1:30"
  const colon = /^(\d+):([0-5]\d)$/.exec(value);
  if (colon) {
    return Number(colon[1]) * 60 + Number(colon[2]);
  }

  // "2h", "45m", "2h 15m", "2h15m"
  const units = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/.exec(value);
  if (units && (units[1] || units[2])) {
    const hours = units[1] ? Number(units[1]) : 0;
    const minutes = units[2] ? Number(units[2]) : 0;
    return Math.round(hours * 60) + minutes;
  }

  return null;
}

/** Convert minutes to (fractional) days. 360 min at 8h/day → 0.75. */
export function minutesToDays(minutes: Minutes, hoursPerDay: number): number {
  if (hoursPerDay <= 0)
    throw new Error("minutesToDays: hoursPerDay must be > 0");
  return minutes / (hoursPerDay * 60);
}
