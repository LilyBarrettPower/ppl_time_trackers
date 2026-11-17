/** Currencies offered in pickers. Any 3-letter code is accepted if typed elsewhere. */
export const CURRENCIES = ["NZD", "AUD", "USD", "GBP", "EUR"];

/** The list, with the current value added at the front if it isn't already there. */
export function currencyOptions(current: string): string[] {
  return CURRENCIES.includes(current) ? CURRENCIES : [current, ...CURRENCIES];
}
