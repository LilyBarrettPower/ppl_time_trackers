import { describe, expect, it } from "vitest";
import type { JobId } from "@/types/domain";
import {
  buildEntrySnapshot,
  calculateEntryAmount,
  calculateJobAmount,
  effectiveHourlyRate,
  resolveRate,
  snapshotForSave,
  summariseJob,
  type BillableEntry,
  type RateContext,
} from "./billing";

const organisation: RateContext["organisation"] = {
  defaultHourlyRateCents: 9500,
  defaultDayRateCents: 70000,
  hoursPerDay: 8,
};

const noClientRates: RateContext["client"] = {
  defaultHourlyRateCents: null,
  defaultDayRateCents: null,
};

function hourlyJob(hourlyRateCents: number | null = null) {
  return {
    billingType: "hourly" as const,
    hourlyRateCents,
    dayRateCents: null,
  };
}

describe("resolveRate: fallback order", () => {
  const client = { defaultHourlyRateCents: 14000, defaultDayRateCents: 85000 };

  it("uses the entry override first", () => {
    expect(
      resolveRate({
        job: hourlyJob(16000),
        client,
        organisation,
        overrideCents: 21000,
      }),
    ).toEqual({ billingType: "hourly", rateCents: 21000, source: "entry" });
  });

  it("then the job rate", () => {
    expect(
      resolveRate({ job: hourlyJob(16000), client, organisation }),
    ).toEqual({
      billingType: "hourly",
      rateCents: 16000,
      source: "job",
    });
  });

  it("then the client default", () => {
    expect(
      resolveRate({ job: hourlyJob(), client, organisation }),
    ).toMatchObject({
      rateCents: 14000,
      source: "client",
    });
  });

  it("then the organisation default", () => {
    expect(
      resolveRate({ job: hourlyJob(), client: noClientRates, organisation }),
    ).toMatchObject({ rateCents: 9500, source: "organisation" });
  });

  it("returns null with source 'none' when no rate is set anywhere", () => {
    expect(
      resolveRate({
        job: hourlyJob(),
        client: noClientRates,
        organisation: { ...organisation, defaultHourlyRateCents: null },
      }),
    ).toMatchObject({ rateCents: null, source: "none" });
  });

  it("uses day rates for day-rate jobs", () => {
    const job = {
      billingType: "day" as const,
      hourlyRateCents: 99999,
      dayRateCents: null,
    };
    expect(resolveRate({ job, client, organisation })).toEqual({
      billingType: "day",
      rateCents: 85000,
      source: "client",
    });
  });

  it("ignores overrides for fixed-price jobs", () => {
    const job = {
      billingType: "fixed" as const,
      hourlyRateCents: null,
      dayRateCents: null,
    };
    expect(
      resolveRate({ job, client, organisation, overrideCents: 21000 }),
    ).toEqual({ billingType: "fixed", rateCents: null, source: "none" });
  });

  it("treats a $0 rate as a real rate, not as 'missing'", () => {
    // A common bug is writing `rate || fallback`, which skips 0.
    expect(
      resolveRate({ job: hourlyJob(0), client, organisation }),
    ).toMatchObject({
      rateCents: 0,
      source: "job",
    });
  });
});

describe("buildEntrySnapshot", () => {
  it("records hoursPerDay only for day-rate jobs", () => {
    const day = {
      billingType: "day" as const,
      hourlyRateCents: null,
      dayRateCents: 80000,
    };
    expect(
      buildEntrySnapshot({ job: day, client: noClientRates, organisation }),
    ).toEqual({
      billingType: "day",
      rateCents: 80000,
      hoursPerDay: 8,
    });
    expect(
      buildEntrySnapshot({
        job: hourlyJob(16000),
        client: noClientRates,
        organisation,
      }),
    ).toEqual({ billingType: "hourly", rateCents: 16000, hoursPerDay: null });
  });
});

const hourly = (
  minutes: number,
  rateCents: number,
  billable = true,
): BillableEntry => ({
  durationMinutes: minutes,
  billable,
  billingType: "hourly",
  rateCents,
  hoursPerDay: null,
});

const day = (
  minutes: number,
  rateCents: number,
  hoursPerDay = 8,
): BillableEntry => ({
  durationMinutes: minutes,
  billable: true,
  billingType: "day",
  rateCents,
  hoursPerDay,
});

describe("calculateEntryAmount", () => {
  it("hourly: minutes × rate", () => {
    expect(calculateEntryAmount(hourly(90, 10000))).toBe(15000); // 1.5h × $100
    expect(calculateEntryAmount(hourly(375, 16000))).toBe(100000); // 6.25h × $160
    expect(calculateEntryAmount(hourly(10, 9500))).toBe(1583); // $15.833… → $15.83
  });

  it("day: (minutes ÷ minutes-per-day) × day rate, as an exact fraction", () => {
    expect(calculateEntryAmount(day(480, 85000))).toBe(85000); // 1 day
    expect(calculateEntryAmount(day(240, 85000))).toBe(42500); // 0.5 day
    expect(calculateEntryAmount(day(360, 85000))).toBe(63750); // 0.75 day
    expect(calculateEntryAmount(day(450, 75000, 7.5))).toBe(75000); // 7.5h day
  });

  it("is 0 for non-billable entries", () => {
    expect(calculateEntryAmount(hourly(120, 16000, false))).toBe(0);
  });

  it("is 0 for fixed-price entries", () => {
    expect(
      calculateEntryAmount({
        durationMinutes: 120,
        billable: true,
        billingType: "fixed",
        rateCents: null,
        hoursPerDay: null,
      }),
    ).toBe(0);
  });

  it("is 0 when no rate was set", () => {
    expect(calculateEntryAmount({ ...hourly(60, 0), rateCents: null })).toBe(0);
  });

  it("throws on a day-rate entry with no hoursPerDay (corrupt data)", () => {
    expect(() =>
      calculateEntryAmount({ ...day(60, 85000), hoursPerDay: null }),
    ).toThrow();
  });
});

describe("calculateJobAmount", () => {
  it("sums entries for hourly jobs", () => {
    const job = { billingType: "hourly" as const, fixedPriceCents: null };
    expect(
      calculateJobAmount(job, [hourly(60, 10000), hourly(30, 10000)]),
    ).toBe(15000);
  });

  it("uses the fixed price for fixed jobs, regardless of time", () => {
    const job = { billingType: "fixed" as const, fixedPriceCents: 1_200_000 };
    expect(calculateJobAmount(job, [])).toBe(1_200_000);
  });
});

describe("effectiveHourlyRate", () => {
  it("divides the amount by hours worked", () => {
    expect(effectiveHourlyRate(200_000, 40 * 60)).toBe(5000); // $2,000 / 40h = $50/hr
  });

  it("is null when no time was logged", () => {
    expect(effectiveHourlyRate(200_000, 0)).toBeNull();
  });
});

describe("summariseJob", () => {
  it("splits billable / non-billable time and tracks budget", () => {
    const job = {
      billingType: "hourly" as const,
      fixedPriceCents: null,
      budgetCents: 50000,
    };
    const summary = summariseJob(job, [
      hourly(120, 10000),
      hourly(60, 10000, false),
    ]);
    expect(summary).toEqual({
      totalMinutes: 180,
      billableMinutes: 120,
      nonBillableMinutes: 60,
      amountCents: 20000,
      effectiveHourlyRateCents: 6667, // $200 over 3h worked
      budgetRemainingCents: 30000,
    });
  });

  it("reports a negative budget remaining when over budget", () => {
    const job = {
      billingType: "hourly" as const,
      fixedPriceCents: null,
      budgetCents: 10000,
    };
    expect(summariseJob(job, [hourly(120, 10000)]).budgetRemainingCents).toBe(
      -10000,
    );
  });
});

const JOB_A = "job_a" as JobId;
const JOB_B = "job_b" as JobId;

describe("snapshotForSave (editing never silently re-prices)", () => {
  const client = { defaultHourlyRateCents: 14000, defaultDayRateCents: 85000 };
  // The job has since changed from hourly to day rate.
  const job = {
    billingType: "day" as const,
    hourlyRateCents: null,
    dayRateCents: 90000,
  };
  const existing = {
    jobId: JOB_A,
    billingType: "hourly" as const,
    hoursPerDay: null,
  };

  it("new entry: resolves from the job", () => {
    expect(
      snapshotForSave({ job, client, organisation, jobId: JOB_A }),
    ).toEqual({
      billingType: "day",
      rateCents: 90000,
      hoursPerDay: 8,
    });
  });

  it("same job with the saved rate kept: original billing type and rate stay", () => {
    expect(
      snapshotForSave({
        job,
        client,
        organisation,
        jobId: JOB_A,
        existing,
        overrideCents: 16000,
      }),
    ).toEqual({ billingType: "hourly", rateCents: 16000, hoursPerDay: null });
  });

  it("same job with the rate cleared: uses the job's current rate", () => {
    expect(
      snapshotForSave({
        job,
        client,
        organisation,
        jobId: JOB_A,
        existing,
        overrideCents: null,
      }),
    ).toMatchObject({ billingType: "day", rateCents: 90000 });
  });

  it("moved to another job: resolves afresh, using any rate given", () => {
    expect(
      snapshotForSave({
        job,
        client,
        organisation,
        jobId: JOB_B,
        existing,
        overrideCents: 95000,
      }),
    ).toEqual({ billingType: "day", rateCents: 95000, hoursPerDay: 8 });
  });

  it("fixed-price entries on the same job stay fixed", () => {
    expect(
      snapshotForSave({
        job: hourlyJob(16000),
        client,
        organisation,
        jobId: JOB_A,
        existing: { jobId: JOB_A, billingType: "fixed", hoursPerDay: null },
      }),
    ).toEqual({ billingType: "fixed", rateCents: null, hoursPerDay: null });
  });
});
