/**
 * Reusable Zod field definitions for parsing HTML form input.
 *
 * Forms submit everything as strings ("85.50", "on", ""), so each field
 * here validates the raw text AND transforms it into the domain value
 * (cents, boolean, null for empty).
 */
import { z } from "zod";
import { parseMoney } from "@/lib/domain/money";
import { parseTimeOfDay } from "@/lib/domain/time";

/** Largest money amount we accept: $10 million. Catches typos like extra zeros. */
const MAX_CENTS = 10_000_000_00;

/** Required text, trimmed. */
export const requiredText = (label: string, max = 200) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

/** Optional text: empty input becomes null. */
export const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((v) => (v === "" ? null : v));

/** Optional email: empty input becomes null. */
export const optionalEmail = z
  .string()
  .trim()
  .pipe(z.union([z.literal(""), z.email("Enter a valid email address")]))
  .transform((v) => (v === "" ? null : v.toLowerCase()));

function toCents(value: string, ctx: z.RefinementCtx): number {
  const cents = parseMoney(value);
  if (cents === null) {
    ctx.addIssue({
      code: "custom",
      message: "Enter an amount like 85 or 85.50",
    });
    return z.NEVER;
  }
  if (cents > MAX_CENTS) {
    ctx.addIssue({ code: "custom", message: "That amount looks too large" });
    return z.NEVER;
  }
  return cents;
}

/** Optional money in dollars ("85.50") → cents (8550), or null if empty. */
export const optionalMoney = z
  .string()
  .trim()
  .transform((v, ctx) => (v === "" ? null : toCents(v, ctx)));

/** Required money in dollars → cents. */
export const requiredMoney = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .transform((v, ctx) => toCents(v, ctx));

/**
 * A checkbox. Browsers send "on" when ticked and *nothing at all* when
 * unticked, so a missing value means false.
 */
export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.boolean()])
  .optional()
  .transform((v) => v === true || v === "on" || v === "true");

/** "YYYY-MM-DD" that is a real calendar date (rejects 2026-02-30). */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date as YYYY-MM-DD")
  .refine((v) => {
    const [y, m, d] = v.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return (
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
    );
  }, "That date doesn't exist");

/**
 * Optional "HH:MM" time: empty input becomes null. A missing field counts
 * as empty, because browsers don't submit disabled inputs at all.
 */
export const optionalTimeOfDay = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (v) => v === "" || parseTimeOfDay(v) !== null,
    "Enter a time like 09:30",
  )
  .transform((v) => (v === "" ? null : v));

/** ISO 4217 currency code, e.g. "nzd" → "NZD". */
export const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. NZD");

/**
 * A non-empty ID string, cast to a branded ID type.
 *
 * A missing value counts as empty: a <select> whose chosen option is a
 * disabled placeholder ("Choose a job…") isn't submitted at all, and we
 * want the friendly message rather than Zod's "expected string".
 */
export const idOf = <T extends string>(label: string) =>
  z
    .string()
    .optional()
    .default("")
    .refine((v) => v.length > 0, `Choose a ${label}`)
    .transform((v) => v as T);
