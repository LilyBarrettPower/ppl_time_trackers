/**
 * Period reporting: turn the time entries for a date range into totals
 * by currency, client, job and team member.
 *
 * Only TIME-BASED billing (hourly and day-rate) is counted in the period
 * totals. A fixed price isn't earned per period. Counting the whole price
 * in every period someone logged time would add it up several times. So
 * fixed-price jobs get their own section (price, hours, effective rate).
 */
import type {
  Cents,
  Client,
  CurrencyCode,
  Job,
  Member,
  Minutes,
  Organisation,
  TimeEntry,
} from "@/types/domain";
import { calculateEntryAmount, effectiveHourlyRate } from "./billing";
import { calculateTotals, gstApplies, type GstTotals } from "./gst";
import { groupBy } from "./reporting";

export interface CurrencyTotals {
  currency: CurrencyCode;
  subtotalCents: Cents;
  gstCents: Cents;
  totalCents: Cents;
}

export interface ClientReportRow {
  client: Client;
  minutes: Minutes;
  billableMinutes: Minutes;
  /** Time-based billing in the period, with this client's GST treatment. */
  totals: GstTotals;
}

export interface JobReportRow {
  job: Job;
  client: Client;
  minutes: Minutes;
  billableMinutes: Minutes;
  /** Excl. GST. Always 0 for fixed-price jobs (see the fixed section). */
  amountCents: Cents;
}

export interface MemberReportRow {
  member: Member;
  minutes: Minutes;
  billableMinutes: Minutes;
  /** Excl. GST, one amount per currency their work was billed in. */
  amounts: { currency: CurrencyCode; cents: Cents }[];
}

export interface FixedJobRow {
  job: Job;
  client: Client;
  minutesInPeriod: Minutes;
  minutesToDate: Minutes;
  priceCents: Cents;
  /** Price ÷ all hours worked so far. */
  effectiveRateCents: Cents | null;
}

export interface Report {
  totalMinutes: Minutes;
  billableMinutes: Minutes;
  /** Time-based totals, one row per currency (business currency first). */
  byCurrency: CurrencyTotals[];
  clients: ClientReportRow[];
  jobs: JobReportRow[];
  members: MemberReportRow[];
  fixedJobs: FixedJobRow[];
}

export interface ReportInput {
  organisation: Pick<Organisation, "gstRegistered" | "gstRateBps" | "currency">;
  clients: readonly Client[];
  jobs: readonly Job[];
  members: readonly Member[];
  /** Entries in the period (already filtered by date, member, client). */
  entries: readonly TimeEntry[];
  /** All-time entries for the period's fixed-price jobs (for "to date"). */
  fixedJobEntriesToDate?: readonly TimeEntry[];
}

const sumMinutes = (list: readonly TimeEntry[]) =>
  list.reduce((s, e) => s + e.durationMinutes, 0);
const billableMinutesOf = (list: readonly TimeEntry[]) =>
  sumMinutes(list.filter((e) => e.billable));
const amountOf = (list: readonly TimeEntry[]) =>
  list.reduce((s, e) => s + calculateEntryAmount(e), 0);

export function buildReport(input: ReportInput): Report {
  const { organisation, entries } = input;
  const jobById = new Map(input.jobs.map((j) => [j.id, j]));
  const clientById = new Map(input.clients.map((c) => [c.id, c]));

  // Entries whose job/client can't be found are ignored rather than crashing.
  const known = entries.filter((e) => {
    const job = jobById.get(e.jobId);
    return job !== undefined && clientById.has(job.clientId);
  });
  const jobOf = (e: TimeEntry) => jobById.get(e.jobId)!;
  const clientOf = (e: TimeEntry) => clientById.get(jobOf(e).clientId)!;

  // ─── By client (GST is per client: some are zero-rated) ───
  const clients = [...groupBy(known, (e) => jobOf(e).clientId).values()]
    .map((list): ClientReportRow => {
      const client = clientOf(list[0]);
      return {
        client,
        minutes: sumMinutes(list),
        billableMinutes: billableMinutesOf(list),
        totals: calculateTotals(amountOf(list), {
          applies: gstApplies(organisation, client),
          rateBps: organisation.gstRateBps,
        }),
      };
    })
    .sort(
      (a, b) =>
        b.totals.subtotalCents - a.totals.subtotalCents ||
        a.client.name.localeCompare(b.client.name),
    );

  // ─── By currency: add up the clients' own totals (never re-calculate GST) ───
  const currencyMap = new Map<CurrencyCode, CurrencyTotals>();
  for (const row of clients) {
    const currency = row.client.currency;
    const t = currencyMap.get(currency) ?? {
      currency,
      subtotalCents: 0,
      gstCents: 0,
      totalCents: 0,
    };
    t.subtotalCents += row.totals.subtotalCents;
    t.gstCents += row.totals.gstCents;
    t.totalCents += row.totals.totalCents;
    currencyMap.set(currency, t);
  }
  const byCurrency = [...currencyMap.values()].sort((a, b) =>
    a.currency === organisation.currency
      ? -1
      : b.currency === organisation.currency
        ? 1
        : a.currency.localeCompare(b.currency),
  );

  // ─── By job ───
  const entriesByJob = groupBy(known, (e) => e.jobId);
  const jobs = [...entriesByJob.values()]
    .map((list): JobReportRow => ({
      job: jobOf(list[0]),
      client: clientOf(list[0]),
      minutes: sumMinutes(list),
      billableMinutes: billableMinutesOf(list),
      amountCents: amountOf(list),
    }))
    .sort((a, b) => b.amountCents - a.amountCents || b.minutes - a.minutes);

  // ─── By team member ───
  const memberById = new Map(input.members.map((m) => [m.id, m]));
  const members = [...groupBy(known, (e) => e.memberId).entries()]
    .flatMap(([memberId, list]): MemberReportRow[] => {
      const member = memberById.get(memberId);
      if (!member) return [];
      const byCur = groupBy(list, (e) => clientOf(e).currency);
      return [
        {
          member,
          minutes: sumMinutes(list),
          billableMinutes: billableMinutesOf(list),
          amounts: [...byCur.entries()].map(([currency, l]) => ({
            currency,
            cents: amountOf(l),
          })),
        },
      ];
    })
    .sort((a, b) => b.minutes - a.minutes);

  // ─── Fixed-price jobs worked on in the period ───
  const toDateByJob = groupBy(
    input.fixedJobEntriesToDate ?? [],
    (e) => e.jobId,
  );
  const fixedJobs = jobs
    .filter((row) => row.job.billingType === "fixed")
    .map((row): FixedJobRow => {
      const minutesToDate = Math.max(
        sumMinutes(toDateByJob.get(row.job.id) ?? []),
        row.minutes,
      );
      const priceCents = row.job.fixedPriceCents ?? 0;
      return {
        job: row.job,
        client: row.client,
        minutesInPeriod: row.minutes,
        minutesToDate,
        priceCents,
        effectiveRateCents: effectiveHourlyRate(priceCents, minutesToDate),
      };
    })
    .sort((a, b) => a.job.name.localeCompare(b.job.name));

  return {
    totalMinutes: sumMinutes(known),
    billableMinutes: billableMinutesOf(known),
    byCurrency,
    clients,
    jobs,
    members,
    fixedJobs,
  };
}
