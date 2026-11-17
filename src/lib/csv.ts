/**
 * Minimal, safe CSV writer (RFC 4180 style), suitable for Excel and Xero.
 */

export type CsvCell = string | number | boolean | null | undefined;

/**
 * Spreadsheet apps run a cell that starts with one of these as a formula.
 * A time entry described as "=HYPERLINK(…)" could then do harm when your
 * accountant opens the file ("CSV injection"). Prefixing an apostrophe
 * makes the app treat it as plain text.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "boolean" ? (value ? "Y" : "N") : String(value);
  // Numbers are ours and safe (e.g. -5 is a real value); only guard text.
  if (typeof value === "string" && FORMULA_START.test(text)) {
    text = `'${text}`;
  }
  // Quote cells containing a delimiter, quote or line break; double inner quotes.
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows → CSV text, with Windows line endings (what Excel expects). */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
