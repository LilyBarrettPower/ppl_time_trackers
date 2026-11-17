import type {
  BillingType,
  Cents,
  Client,
  Job,
  JobId,
  Minutes,
  Organisation,
  TimeEntry,
} from "@/types/domain";
import { multiplyRatio } from "./money";

// ─── Rate resolution ────────────────────────────────────────────────────────

/** Where a rate came from, so the UI can explain it ("client default"). */
export type RateSource = "entry" | "job" | "client" | "organisation" | "none";

export interface ResolvedRate {
  billingType: BillingType;
  /** Hourly or day rate. Null for fixed jobs, or when no rate is set anywhere. */
  rateCents: Cents | null;
  source: RateSource;
}

export interface RateContext {
  job: Pick<Job, "billingType" | "hourlyRateCents" | "dayRateCents">;
  client: Pick<Client, "defaultHourlyRateCents" | "defaultDayRateCents">;
  organisation: Pick<
    Organisation,
    "defaultHourlyRateCents" | "defaultDayRateCents" | "hoursPerDay"
  >;
  /** A rate typed manually on the time entry. Ignored for fixed jobs. */
  overrideCents?: Cents | null;
}

/**
 * Work out which rate applies, checking in order:
 * entry override → job → client default → organisation default.
 */
export function resolveRate({
  job,
  client,
  organisation,
  overrideCents = null,
}: RateContext): ResolvedRate {
  const { billingType } = job;

  // Fixed-price jobs aren't billed per unit of time.
  if (billingType === "fixed") {
    return { billingType, rateCents: null, source: "none" };
  }

  const candidates: [RateSource, Cents | null][] =
    billingType === "hourly"
      ? [
          ["entry", overrideCents],
          ["job", job.hourlyRateCents],
          ["client", client.defaultHourlyRateCents],
          ["organisation", organisation.defaultHourlyRateCents],
        ]
      : [
          ["entry", overrideCents],
          ["job", job.dayRateCents],
          ["client", client.defaultDayRateCents],
          ["organisation", organisation.defaultDayRateCents],
        ];

  for (const [source, rateCents] of candidates) {
    if (rateCents !== null) return { billingType, rateCents, source };
  }
  return { billingType, rateCents: null, source: "none" };
}

/** The snapshot fields to store on a time entry when it's saved. */
export type EntrySnapshot = Pick<
  TimeEntry,
  "billingType" | "rateCents" | "hoursPerDay"
>;

export function buildEntrySnapshot(context: RateContext): EntrySnapshot {
  const { billingType, rateCents } = resolveRate(context);
  return {
    billingType,
    rateCents,
    hoursPerDay:
      billingType === "day" ? context.organisation.hoursPerDay : null,
  };
}

// ─── Amounts ────────────────────────────────────────────────────────────────

/** The fields of a time entry that affect its amount. */
export type BillableEntry = Pick<
  TimeEntry,
  "durationMinutes" | "billable" | "billingType" | "rateCents" | "hoursPerDay"
>;

/**
 * The billable amount (excl. GST) for a single time entry, using its
 * snapshot. Fixed-price and non-billable entries are worth 0 individually.
 */
export function calculateEntryAmount(entry: BillableEntry): Cents {
  if (!entry.billable || entry.rateCents === null) return 0;

  switch (entry.billingType) {
    case "hourly":
      return multiplyRatio(entry.rateCents, entry.durationMinutes, 60);

    case "day": {
      if (!entry.hoursPerDay || entry.hoursPerDay <= 0) {
        // A day-rate entry without hoursPerDay is corrupt data. Fail loudly
        // rather than silently billing $0.
        throw new Error("Day-rate entry is missing hoursPerDay");
      }
      const minutesPerDay = entry.hoursPerDay * 60;
      return multiplyRatio(
        entry.rateCents,
        entry.durationMinutes,
        minutesPerDay,
      );
    }

    case "fixed":
      return 0;
  }
}

/**
 * The billable amount (excl. GST) for a whole job.
 * Fixed jobs are worth their fixed price; others are the sum of entries.
 */
export function calculateJobAmount(
  job: Pick<Job, "billingType" | "fixedPriceCents">,
  entries: readonly BillableEntry[],
): Cents {
  if (job.billingType === "fixed") return job.fixedPriceCents ?? 0;
  return entries.reduce((sum, e) => sum + calculateEntryAmount(e), 0);
}

/**
 * What the work actually earned per hour: amount ÷ hours worked.
 * Most useful for fixed-price jobs ("we quoted $2,000 and it took 40h,
 * so we earned $50/hr"). Null when no time has been logged.
 */
export function effectiveHourlyRate(
  amountCents: Cents,
  minutes: Minutes,
): Cents | null {
  if (minutes <= 0) return null;
  return multiplyRatio(amountCents, 60, minutes);
}

export interface JobSummary {
  totalMinutes: Minutes;
  billableMinutes: Minutes;
  nonBillableMinutes: Minutes;
  amountCents: Cents;
  effectiveHourlyRateCents: Cents | null;
  /** Null when the job has no budget. Negative means over budget. */
  budgetRemainingCents: Cents | null;
}

export function summariseJob(
  job: Pick<Job, "billingType" | "fixedPriceCents" | "budgetCents">,
  entries: readonly BillableEntry[],
): JobSummary {
  let billableMinutes = 0;
  let nonBillableMinutes = 0;
  for (const e of entries) {
    if (e.billable) billableMinutes += e.durationMinutes;
    else nonBillableMinutes += e.durationMinutes;
  }
  const totalMinutes = billableMinutes + nonBillableMinutes;
  const amountCents = calculateJobAmount(job, entries);

  return {
    totalMinutes,
    billableMinutes,
    nonBillableMinutes,
    amountCents,
    effectiveHourlyRateCents: effectiveHourlyRate(amountCents, totalMinutes),
    budgetRemainingCents:
      job.budgetCents === null ? null : job.budgetCents - amountCents,
  };
}

/**
 * The snapshot to store when a time entry is saved (created or edited).
 *
 * Editing must never silently re-price old work:
 *  - New entry, or moved to a different job → resolve the rate afresh.
 *  - Same job with a rate given (the edit form pre-fills the saved rate)
 *    → keep that rate and the billing type it was logged under.
 *  - Same job with the rate cleared → use the job's current rate.
 */
export function snapshotForSave(
  context: RateContext & {
    jobId: JobId;
    existing?: Pick<TimeEntry, "jobId" | "billingType" | "hoursPerDay"> | null;
  },
): EntrySnapshot {
  const { existing, jobId, overrideCents = null } = context;
  const sameJob = existing != null && existing.jobId === jobId;

  if (sameJob && overrideCents !== null && existing.billingType !== "fixed") {
    return {
      billingType: existing.billingType,
      rateCents: overrideCents,
      hoursPerDay: existing.hoursPerDay,
    };
  }
  if (sameJob && existing.billingType === "fixed") {
    return { billingType: "fixed", rateCents: null, hoursPerDay: null };
  }
  return buildEntrySnapshot(context);
}
