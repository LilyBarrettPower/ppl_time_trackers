import type { BasisPoints } from "@/types/domain";

/** Whole number with an optional decimal part of 1–2 digits, e.g. "15", "7.5", "12.25". */
const DECIMAL_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Parse "12.5" into hundredths (1250), working on the text like
 * parseMoney does, so there are no floating-point surprises.
 * Returns null for anything that isn't a non-negative number with at
 * most two decimal places.
 */
function parseHundredths(input: string): number | null {
  const match = DECIMAL_PATTERN.exec(input.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const total = whole * 100 + fraction;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * A percentage typed by a person → basis points. "15" → 1500, "12.5" → 1250.
 * Returns null if invalid or over 100%.
 */
export function parsePercent(input: string): BasisPoints | null {
  const bps = parseHundredths(input.replace(/%$/, ""));
  return bps !== null && bps <= 10_000 ? bps : null;
}

/** Basis points → text for a form input. 1500 → "15", 1250 → "12.5". */
export function bpsToInputValue(bps: BasisPoints): string {
  return String(bps / 100);
}

/**
 * Hours in a working day: "8" → 8, "7.5" → 7.5. Allows quarter-hour
 * precision or finer (two decimals), from 1 to 24 hours.
 */
export function parseHoursPerDay(input: string): number | null {
  const hundredths = parseHundredths(input);
  if (hundredths === null || hundredths < 100 || hundredths > 2400) {
    return null;
  }
  return hundredths / 100;
}

/** Largest quantity we accept on a part. Catches typos like extra zeros. */
const MAX_QUANTITY_HUNDREDTHS = 100_000_00;

/**
 * A quantity typed by a person: "3" → 3, "2.5" → 2.5. More than zero, at
 * most two decimal places.
 */
export function parseQuantity(input: string): number | null {
  const hundredths = parseHundredths(input);
  if (hundredths === null || hundredths <= 0) return null;
  if (hundredths > MAX_QUANTITY_HUNDREDTHS) return null;
  return hundredths / 100;
}
