import { describe, expect, it } from "vitest";
import { calculateTotals, gstApplies } from "@/lib/domain/gst";
import { resolveRate, summariseJob } from "@/lib/domain/billing";
import { createSampleData } from "./seed";

const data = createSampleData();

const jobById = (id: string) => data.jobs.find((j) => j.id === id)!;
const entriesFor = (jobId: string) =>
  data.timeEntries.filter((e) => e.jobId === jobId);

describe("sample data integrity", () => {
  it("has unique IDs", () => {
    const ids = [
      ...data.members.map((x) => x.id),
      ...data.clients.map((x) => x.id),
      ...data.jobs.map((x) => x.id),
      ...data.timeEntries.map((x) => x.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only references things that exist", () => {
    const clientIds = new Set(data.clients.map((c) => c.id));
    const jobIds = new Set(data.jobs.map((j) => j.id));
    const memberIds = new Set(data.members.map((m) => m.id));

    for (const job of data.jobs) expect(clientIds).toContain(job.clientId);
    for (const e of data.timeEntries) {
      expect(jobIds).toContain(e.jobId);
      expect(memberIds).toContain(e.memberId);
    }
  });

  it("stores all money as whole cents", () => {
    const amounts = [
      ...data.clients.flatMap((c) => [
        c.defaultHourlyRateCents,
        c.defaultDayRateCents,
      ]),
      ...data.jobs.flatMap((j) => [
        j.hourlyRateCents,
        j.dayRateCents,
        j.fixedPriceCents,
        j.budgetCents,
      ]),
      ...data.timeEntries.map((e) => e.rateCents),
    ].filter((v) => v !== null);
    for (const cents of amounts) expect(Number.isInteger(cents)).toBe(true);
  });

  it("has start/end times that agree with the duration", () => {
    for (const e of data.timeEntries.filter((e) => e.startTime && e.endTime)) {
      const [sh, sm] = e.startTime!.split(":").map(Number);
      const [eh, em] = e.endTime!.split(":").map(Number);
      expect(eh * 60 + em - (sh * 60 + sm)).toBe(e.durationMinutes);
    }
  });

  it("returns an independent copy each time", () => {
    const copy = createSampleData();
    copy.clients[0].name = "Changed";
    expect(createSampleData().clients[0].name).not.toBe("Changed");
  });
});

describe("sample data exercises every rate source", () => {
  it("covers entry, job, client and organisation rates", () => {
    const sources = new Set(
      data.timeEntries.map((e) => {
        const job = jobById(e.jobId);
        const client = data.clients.find((c) => c.id === job.clientId)!;
        // An entry used an override if its snapshot differs from the job's rate.
        const withoutOverride = resolveRate({
          job,
          client,
          organisation: data.organisation,
        });
        return e.rateCents !== withoutOverride.rateCents
          ? "entry"
          : withoutOverride.source;
      }),
    );
    expect(sources).toEqual(
      new Set(["entry", "job", "client", "organisation", "none"]),
    );
  });
});

describe("sample job totals (checked by hand)", () => {
  it("Customer portal: hourly at $160, one non-billable entry", () => {
    // 4h + 7.5h + 6.25h billable = 17.75h × $160 = $2,840
    expect(
      summariseJob(jobById("job_portal"), entriesFor("job_portal")),
    ).toEqual({
      totalMinutes: 1155,
      billableMinutes: 1065,
      nonBillableMinutes: 90,
      amountCents: 284000,
      effectiveHourlyRateCents: 14753, // $2,840 over 19.25h worked
      budgetRemainingCents: 1_716_000, // $20,000 − $2,840
    });
  });

  it("Monthly support: client rate $140 plus a $210 override", () => {
    // 0.75h × $140 = $105, + 2h × $210 = $420 → $525
    expect(
      summariseJob(jobById("job_support"), entriesFor("job_support"))
        .amountCents,
    ).toBe(52500);
  });

  it("Office fit-out: day rate $850, 8h days", () => {
    // 1 + 0.5 + 0.75 = 2.25 days × $850 = $1,912.50
    expect(
      summariseJob(jobById("job_fitout"), entriesFor("job_fitout")).amountCents,
    ).toBe(191250);
  });

  it("Payments API: fixed $12,000 over 20h = $600/hr effective", () => {
    const summary = summariseJob(jobById("job_api"), entriesFor("job_api"));
    expect(summary.amountCents).toBe(1_200_000);
    expect(summary.totalMinutes).toBe(1200);
    expect(summary.effectiveHourlyRateCents).toBe(60000);
  });

  it("Website refresh: organisation default $95", () => {
    // 3h × $95 = $285
    expect(
      summariseJob(jobById("job_website"), entriesFor("job_website"))
        .amountCents,
    ).toBe(28500);
  });
});

describe("sample GST totals per client", () => {
  const totalsFor = (clientId: string) => {
    const client = data.clients.find((c) => c.id === clientId)!;
    const subtotal = data.jobs
      .filter((j) => j.clientId === clientId)
      .reduce(
        (sum, j) => sum + summariseJob(j, entriesFor(j.id)).amountCents,
        0,
      );
    return calculateTotals(subtotal, {
      applies: gstApplies(data.organisation, client),
      rateBps: data.organisation.gstRateBps,
    });
  };

  it("Harbour: $3,365.00 + GST $504.75 = $3,869.75", () => {
    expect(totalsFor("cli_harbour")).toMatchObject({
      subtotalCents: 336500,
      gstCents: 50475,
      totalCents: 386975,
    });
  });

  it("Pacific (overseas): zero-rated, no GST", () => {
    expect(totalsFor("cli_pacific")).toMatchObject({
      subtotalCents: 1_200_000,
      gstCents: 0,
      totalCents: 1_200_000,
    });
  });
});
