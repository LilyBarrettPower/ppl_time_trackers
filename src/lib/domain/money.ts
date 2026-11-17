import type { Cents } from "@/types/domain";

/** Accepts "85", "85.5", "85.50", "1,250.00", "$85". Nothing else. */
const MONEY_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Parse money typed by a person into integer cents.
 * Returns null if the text isn't a valid non-negative amount.
 *
 * Works on the *text* (dollars part + cents part) rather than using
 * parseFloat, because floats can't represent most decimals exactly:
 * parseFloat("19.99") * 100 === 1998.9999999999998.
 */
export function parseMoney(input: string): Cents | null {
  const cleaned = input.trim().replace(/^\$/, "").replace(/,/g, "");
  const match = MONEY_PATTERN.exec(cleaned);
  if (!match) return null;

  const dollars = Number(match[1]);
  const cents = Number((match[2] ?? "").padEnd(2, "0")); // "5" → "50"
  const total = dollars * 100 + cents;

  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Format cents as a plain decimal for a form input: 8550 → "85.50".
 * (For display with a currency symbol, use formatMoney in lib/format.)
 */
export function centsToInputValue(cents: Cents | null): string {
  if (cents === null) return "";
  const dollars = Math.floor(cents / 100);
  const remainder = String(cents % 100).padStart(2, "0");
  return `${dollars}.${remainder}`;
}

/**
 * Multiply an amount by a ratio and round to the nearest cent, rounding
 * only once at the end. E.g. 90 minutes of a $100/hr rate:
 * multiplyRatio(10000, 90, 60) → 15000.
 */
export function multiplyRatio(
  amount: Cents,
  numerator: number,
  denominator: number,
): Cents {
  if (denominator === 0) throw new Error("multiplyRatio: denominator is 0");
  return Math.round((amount * numerator) / denominator);
}
