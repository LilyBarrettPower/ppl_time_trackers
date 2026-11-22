import { describe, expect, it } from "vitest";
import { clientSchema } from "./client";
import { jobSchema } from "./job";
import { timeEntrySchema } from "./time-entry";
import { timerStopSchema } from "./timer";

/** The message for one field, or undefined if that field is valid. */
function errorFor(
  result: {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  },
  field: string,
) {
  return result.error?.issues.find((i) => i.path[0] === field)?.message;
}

describe("clientSchema", () => {
  const valid = {
    name: "  Harbour Software Ltd  ",
    contactName: "",
    email: "Accounts@Harbour.example.com",
    phone: "",
    address: "",
    notes: "",
    currency: "nzd",
    gstApplies: "on",
    defaultHourlyRateCents: "140",
    defaultDayRateCents: "",
  };

  it("transforms form strings into domain values", () => {
    expect(clientSchema.parse(valid)).toEqual({
      name: "Harbour Software Ltd",
      contactName: null,
      email: "accounts@harbour.example.com",
      phone: null,
      address: null,
      notes: null,
      currency: "NZD",
      gstApplies: true,
      defaultHourlyRateCents: 14000,
      defaultDayRateCents: null,
    });
  });

  it("treats a missing checkbox as false", () => {
    const { gstApplies, ...withoutCheckbox } = valid;
    void gstApplies;
    expect(clientSchema.parse(withoutCheckbox).gstApplies).toBe(false);
  });

  it("reports friendly errors per field", () => {
    const result = clientSchema.safeParse({
      ...valid,
      name: "   ",
      email: "not-an-email",
      defaultHourlyRateCents: "abc",
    });
    expect(result.success).toBe(false);
    expect(errorFor(result, "name")).toBe("Name is required");
    expect(errorFor(result, "email")).toBe("Enter a valid email address");
    expect(errorFor(result, "defaultHourlyRateCents")).toBe(
      "Enter an amount like 85 or 85.50",
    );
  });
});

describe("jobSchema", () => {
  const base = {
    clientId: "cli_harbour",
    name: "Portal",
    description: "",
    status: "active",
    hourlyRateCents: "",
    dayRateCents: "",
    fixedPriceCents: "",
    budgetCents: "",
  };

  it("requires a price for fixed-price jobs", () => {
    const result = jobSchema.safeParse({ ...base, billingType: "fixed" });
    expect(errorFor(result, "fixedPriceCents")).toBe(
      "Fixed-price jobs need a price",
    );
  });

  it("clears rates that don't match the billing type", () => {
    const job = jobSchema.parse({
      ...base,
      billingType: "hourly",
      hourlyRateCents: "160",
      dayRateCents: "850", // stale value from before switching to hourly
    });
    expect(job.hourlyRateCents).toBe(16000);
    expect(job.dayRateCents).toBeNull();
  });

  it("clears the budget for fixed-price jobs", () => {
    const job = jobSchema.parse({
      ...base,
      billingType: "fixed",
      fixedPriceCents: "12000",
      budgetCents: "5000",
    });
    expect(job.fixedPriceCents).toBe(1_200_000);
    expect(job.budgetCents).toBeNull();
  });

  it("keeps the budget for hourly jobs", () => {
    const job = jobSchema.parse({
      ...base,
      billingType: "hourly",
      budgetCents: "5000",
    });
    expect(job.budgetCents).toBe(500_000);
  });

  it("rejects an unknown billing type", () => {
    const result = jobSchema.safeParse({ ...base, billingType: "weekly" });
    expect(errorFor(result, "billingType")).toBe("Choose a billing type");
  });
});

describe("timeEntrySchema", () => {
  const base = {
    jobId: "job_portal",
    memberId: "mem_alex",
    date: "2026-11-17",
    startTime: "",
    endTime: "",
    duration: "",
    description: "Work",
    billable: "on",
    rateOverrideCents: "",
  };

  it("calculates duration from start and end times", () => {
    const entry = timeEntrySchema.parse({
      ...base,
      startTime: "09:00",
      endTime: "11:30",
    });
    expect(entry.durationMinutes).toBe(150);
    expect(entry).not.toHaveProperty("duration");
  });

  it("accepts a typed duration instead", () => {
    expect(
      timeEntrySchema.parse({ ...base, duration: "1h 30m" }).durationMinutes,
    ).toBe(90);
  });

  it("treats missing (disabled) fields as empty", () => {
    // Browsers don't submit disabled inputs, so these keys can be absent.
    const { startTime, endTime, ...withoutTimes } = base;
    void startTime;
    void endTime;
    const entry = timeEntrySchema.parse({ ...withoutTimes, duration: "2" });
    expect(entry).toMatchObject({
      startTime: null,
      endTime: null,
      durationMinutes: 120,
    });

    const { duration, ...withoutDuration } = base;
    void duration;
    expect(
      timeEntrySchema.parse({
        ...withoutDuration,
        startTime: "09:00",
        endTime: "10:15",
      }).durationMinutes,
    ).toBe(75);
  });

  it("requires both start and end if either is given", () => {
    const result = timeEntrySchema.safeParse({ ...base, startTime: "09:00" });
    expect(errorFor(result, "endTime")).toBe(
      "Enter both a start and an end time",
    );
  });

  it("requires a duration when no times are given", () => {
    const result = timeEntrySchema.safeParse(base);
    expect(errorFor(result, "duration")).toMatch(/Enter a duration/);
  });

  it("gives a friendly error when the job isn't submitted at all", () => {
    // A disabled placeholder <option> means the field is missing entirely.
    const { jobId, ...withoutJob } = base;
    void jobId;
    const result = timeEntrySchema.safeParse({ ...withoutJob, duration: "1" });
    expect(errorFor(result, "jobId")).toBe("Choose a job");
  });

  it("reports timing errors alongside other field errors", () => {
    // Zod normally skips whole-form checks once a field fails; we don't.
    const result = timeEntrySchema.safeParse({ ...base, jobId: "" });
    expect(errorFor(result, "jobId")).toBe("Choose a job");
    expect(errorFor(result, "duration")).toMatch(/Enter a duration/);
  });

  it("doesn't double-report a time that's already invalid", () => {
    const result = timeEntrySchema.safeParse({
      ...base,
      startTime: "9am",
      endTime: "10:00",
    });
    const startErrors = result.error!.issues.filter(
      (i) => i.path[0] === "startTime",
    );
    expect(startErrors.map((i) => i.message)).toEqual([
      "Enter a time like 09:30",
    ]);
  });

  it("rejects zero and over-24-hour durations", () => {
    expect(timeEntrySchema.safeParse({ ...base, duration: "0" }).success).toBe(
      false,
    );
    expect(timeEntrySchema.safeParse({ ...base, duration: "25" }).success).toBe(
      false,
    );
  });

  it("rejects dates that don't exist", () => {
    const result = timeEntrySchema.safeParse({
      ...base,
      date: "2026-02-30",
      duration: "1",
    });
    expect(errorFor(result, "date")).toBe("That date doesn't exist");
  });

  it("parses an optional rate override", () => {
    const entry = timeEntrySchema.parse({
      ...base,
      duration: "2",
      rateOverrideCents: "210",
    });
    expect(entry.rateOverrideCents).toBe(21000);
  });
});

describe("timerStopSchema", () => {
  const base = {
    startedAt: "2026-11-16T20:00:00.000Z",
    stoppedMsAgo: "4200",
    description: "  Fixed the login page ",
    billable: "on",
  };

  it("parses what was typed after stopping", () => {
    expect(timerStopSchema.parse(base)).toEqual({
      startedAt: "2026-11-16T20:00:00.000Z",
      stoppedMsAgo: 4200,
      description: "Fixed the login page",
      billable: true,
      startJobId: null,
    });
  });

  it("accepts the job to switch to", () => {
    expect(
      timerStopSchema.parse({ ...base, startJobId: "job_1" }).startJobId,
    ).toBe("job_1");
  });

  it("treats an unticked billable box as not billable", () => {
    const { billable, ...unticked } = base;
    void billable;
    expect(timerStopSchema.parse(unticked).billable).toBe(false);
  });

  it("treats a missing or odd stop time as just now", () => {
    for (const stoppedMsAgo of [undefined, "abc", "-5", "Infinity"]) {
      expect(
        timerStopSchema.parse({ ...base, stoppedMsAgo }).stoppedMsAgo,
      ).toBe(0);
    }
  });

  it("limits the description length", () => {
    const result = timerStopSchema.safeParse({
      ...base,
      description: "x".repeat(1001),
    });
    expect(errorFor(result, "description")).toBe(
      "Must be 1000 characters or fewer",
    );
  });
});
