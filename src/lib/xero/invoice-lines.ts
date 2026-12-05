/**
 * Turning a job's time into Xero invoice lines. Pure functions, so the
 * rules are easy to test.
 *
 *  - One line per time entry: hourly entries in hours, day-rate entries in
 *    days, at the rate saved on the entry. Amounts are excl. GST.
 *  - Non-billable entries, and time on fixed-price jobs, go on at $0, so
 *    the client sees the work.
 *  - A fixed-price job's price is one line, the first time it's sent.
 */
import { formatDate, formatDuration } from "@/lib/format";
import type { Client, Job, Organisation, TimeEntry } from "@/types/domain";
import { gstApplies } from "@/lib/domain/gst";

/** A line on a Xero invoice. Lines read back from Xero carry more fields. */
export interface XeroLineItem {
  LineItemID?: string;
  Description: string;
  Quantity: number;
  UnitAmount: number;
  AccountCode?: string;
  TaxType?: string;
  [field: string]: unknown;
}

/** Which Xero account and tax rate the lines go to. */
export interface LineCoding {
  accountCode?: string;
  taxType?: string;
}

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** Xero takes quantities to 4 decimal places and amounts to 2. */
const dollars = (cents: number) => round(cents / 100, 2);

export function entryLine(entry: TimeEntry, coding: LineCoding): XeroLineItem {
  const label = `${formatDate(entry.date)} – ${entry.description || "Work"}`;
  const charged =
    entry.billable && entry.billingType !== "fixed" && entry.rateCents !== null;
  const note = entry.billable ? "" : " (no charge)";

  if (entry.billingType === "day" && entry.hoursPerDay) {
    return {
      Description: `${label} (${formatDuration(entry.durationMinutes)})${note}`,
      Quantity: round(entry.durationMinutes / (entry.hoursPerDay * 60), 4),
      UnitAmount: charged ? dollars(entry.rateCents!) : 0,
      ...codingFields(coding),
    };
  }
  return {
    Description: `${label}${note}`,
    Quantity: round(entry.durationMinutes / 60, 4),
    UnitAmount: charged ? dollars(entry.rateCents!) : 0,
    ...codingFields(coding),
  };
}

export function fixedPriceLine(
  job: Pick<Job, "name" | "fixedPriceCents">,
  coding: LineCoding,
): XeroLineItem {
  return {
    Description: `${job.name} – fixed price`,
    Quantity: 1,
    UnitAmount: dollars(job.fixedPriceCents ?? 0),
    ...codingFields(coding),
  };
}

function codingFields({ accountCode, taxType }: LineCoding) {
  return {
    ...(accountCode ? { AccountCode: accountCode } : {}),
    ...(taxType ? { TaxType: taxType } : {}),
  };
}

// ─── Choosing the account and tax rate ─────────────────────────────────────

export interface XeroAccount {
  Code?: string;
  Name?: string;
  Class?: string;
  Status?: string;
}

/** The standard "Sales" account (200) if there is one, else the first income account. */
export function chooseAccountCode(
  accounts: readonly XeroAccount[],
): string | undefined {
  const income = accounts.filter(
    (a) => a.Class === "REVENUE" && a.Status !== "ARCHIVED" && a.Code,
  );
  return (income.find((a) => a.Code === "200") ?? income[0])?.Code;
}

export interface XeroTaxRate {
  Name?: string;
  TaxType?: string;
  Status?: string;
  ReportTaxType?: string;
  CanApplyToRevenue?: boolean;
  EffectiveRate?: number | string;
}

/**
 * The tax rate for a client's lines:
 *  - not GST registered → no tax ("NONE")
 *  - GST applies → New Zealand's "GST on Income" (OUTPUT2), else any
 *    active sales rate at the business's GST rate
 *  - zero-rated client (e.g. overseas) → "Zero Rated" (ZERORATEDOUTPUT),
 *    else any active 0% sales rate
 * Undefined means "let Xero use the account's default".
 */
export function chooseTaxType(
  context: {
    organisation: Pick<Organisation, "gstRegistered" | "gstRateBps">;
    client: Pick<Client, "gstApplies">;
  },
  taxRates: readonly XeroTaxRate[],
): string | undefined {
  if (!context.organisation.gstRegistered) return "NONE";
  const usable = taxRates.filter(
    (r) => r.Status === "ACTIVE" && r.CanApplyToRevenue !== false,
  );
  const rate = (r: XeroTaxRate) => Number(r.EffectiveRate ?? NaN);

  if (gstApplies(context.organisation, context.client)) {
    const wanted = context.organisation.gstRateBps / 100;
    return (
      usable.find((r) => r.TaxType === "OUTPUT2") ??
      usable.find((r) => r.ReportTaxType === "OUTPUT" && rate(r) === wanted)
    )?.TaxType;
  }
  return (
    usable.find((r) => r.TaxType === "ZERORATEDOUTPUT") ??
    usable.find(
      (r) => rate(r) === 0 && (r.ReportTaxType ?? "").endsWith("OUTPUT"),
    )
  )?.TaxType;
}
