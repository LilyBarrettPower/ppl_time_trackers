/**
 * Display formatting. Values are only turned into strings here, at the
 * last moment — everywhere else they stay as cents / minutes / ISO dates.
 */
import type {
  BillingType,
  Cents,
  CurrencyCode,
  ISODate,
  Minutes,
} from "@/types/domain";

const LOCALE = "en-NZ";

// Creating Intl formatters is relatively slow, so we cache one per currency.
const moneyFormatters = new Map<CurrencyCode, Intl.NumberFormat>();

/** 8550 → "$85.50" (NZD). Other currencies show their code, e.g. "US$85.50". */
export function formatMoney(
  cents: Cents,
  currency: CurrencyCode = "NZD",
): string {
  let formatter = moneyFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency,
    });
    moneyFormatters.set(currency, formatter);
  }
  // Dividing by 100 here is safe: it's for display only, never stored.
  return formatter.format(cents / 100);
}

const RATE_SUFFIX: Record<Exclude<BillingType, "fixed">, string> = {
  hourly: "/hr",
  day: "/day",
};

/** "$140.00/hr", "$850.00/day", or "$12,000.00 fixed". */
export function formatRate(
  cents: Cents,
  billingType: BillingType,
  currency: CurrencyCode = "NZD",
): string {
  const amount = formatMoney(cents, currency);
  return billingType === "fixed"
    ? `${amount} fixed`
    : `${amount}${RATE_SUFFIX[billingType]}`;
}

/** 135 → "2h 15m", 45 → "45m", 120 → "2h", 0 → "0m". */
export function formatDuration(minutes: Minutes): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

const decimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

/** 135 → "2.25" (decimal hours, as used on invoices). */
export function formatHours(minutes: Minutes): string {
  return decimal.format(minutes / 60);
}

/** 1 → "1 day", 0.75 → "0.75 days". */
export function formatDays(days: number): string {
  return `${decimal.format(days)} ${days === 1 ? "day" : "days"}`;
}

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  // ISODate has no timezone, so we treat it as UTC and format it as UTC.
  // Otherwise "2026-11-17" could display as the 16th on a machine set to
  // a timezone behind UTC.
  timeZone: "UTC",
});

/** "2026-11-17" → "Tue 17 Nov 2026" (exact punctuation depends on locale data). */
export function formatDate(date: ISODate): string {
  const [y, m, d] = date.split("-").map(Number);
  return dateFormatter.format(new Date(Date.UTC(y, m - 1, d)));
}

const kmFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** 1234 → "1,234 km". Rounds to whole km (business shares can be fractional). */
export function formatKm(km: number): string {
  return `${kmFormatter.format(km)} km`;
}

/** A moment in a time zone: "Tue, 24 Nov, 8:15 am". */
export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** 3250 basis points → "32.5%"; -2500 → "-25%". */
export function formatPercentBps(bps: number): string {
  return `${decimal.format(Math.round(bps / 10) / 10)}%`;
}
