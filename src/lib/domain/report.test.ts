import { describe, expect, it } from "vitest";
import { createSampleData } from "@/lib/data/sample/seed";
import type { Client, ClientId } from "@/types/domain";
import { buildReport } from "./report";

const data = createSampleData();
const base = {
  organisation: data.organisation,
  clients: data.clients,
  jobs: data.jobs,
  members: data.members,
};

describe("buildReport: all November sample entries (checked by hand)", () => {
  const report = buildReport({
    ...base,
    entries: data.timeEntries,
    fixedJobEntriesToDate: data.timeEntries.filter(
      (e) => e.jobId === "job_api",
    ),
  });

  it("totals all time logged", () => {
    expect(report.totalMinutes).toBe(3780); // 63h
    expect(report.billableMinutes).toBe(3690); // 61h 30m
  });

  it("totals time-based billing, adding up each client's own GST", () => {
    // Harbour 3,365.00 + Southern 1,912.50 + Greenleaf 285.00 (Pacific is fixed-price)
    // GST: 504.75 + 286.88 + 42.75 = 834.38
    expect(report.byCurrency).toEqual([
      {
        currency: "NZD",
        subtotalCents: 556250,
        gstCents: 83438,
        totalCents: 639688,
      },
    ]);
  });

  it("lists clients by amount, with zero-rating respected", () => {
    expect(
      report.clients.map((c) => [c.client.name, c.totals.subtotalCents]),
    ).toEqual([
      ["Harbour Software Ltd", 336500],
      ["Southern Building Co", 191250],
      ["Greenleaf Cafe", 28500],
      ["Pacific Ventures Inc", 0], // fixed-price only: no time-based billing
    ]);
    const pacific = report.clients.find((c) => c.client.id === "cli_pacific")!;
    expect(pacific.minutes).toBe(1200);
    expect(pacific.totals.gstRateBps).toBe(0);
  });

  it("splits by team member", () => {
    expect(
      report.members.map((m) => [
        m.member.name,
        m.minutes,
        m.billableMinutes,
        m.amounts,
      ]),
    ).toEqual([
      ["Sam Taylor", 2205, 2205, [{ currency: "NZD", cents: 376000 }]],
      ["Alex Morgan", 1575, 1485, [{ currency: "NZD", cents: 180250 }]],
    ]);
  });

  it("lists jobs by amount", () => {
    expect(report.jobs[0]).toMatchObject({ amountCents: 284000 });
    expect(report.jobs[0].job.name).toBe("Customer portal rebuild");
    const api = report.jobs.find((j) => j.job.id === "job_api")!;
    expect(api.amountCents).toBe(0);
  });

  it("reports fixed-price jobs separately with effective rate to date", () => {
    expect(report.fixedJobs).toHaveLength(1);
    expect(report.fixedJobs[0]).toMatchObject({
      minutesInPeriod: 1200,
      minutesToDate: 1200,
      priceCents: 1_200_000,
      effectiveRateCents: 60000, // $12,000 / 20h
    });
  });
});

describe("buildReport: a narrower period", () => {
  it("uses all-time hours for the fixed job's effective rate", () => {
    const period = data.timeEntries.filter((e) => e.date >= "2026-11-13");
    const report = buildReport({
      ...base,
      entries: period,
      fixedJobEntriesToDate: data.timeEntries.filter(
        (e) => e.jobId === "job_api",
      ),
    });
    const api = report.fixedJobs[0];
    expect(api.minutesInPeriod).toBe(780); // 8h + 5h this period
    expect(api.minutesToDate).toBe(1200); // 20h overall
  });

  it("returns empty sections when there are no entries", () => {
    const report = buildReport({ ...base, entries: [] });
    expect(report).toMatchObject({
      totalMinutes: 0,
      byCurrency: [],
      clients: [],
      jobs: [],
      members: [],
      fixedJobs: [],
    });
  });
});

describe("buildReport: multiple currencies", () => {
  it("keeps currencies separate, business currency first", () => {
    const clients: Client[] = data.clients.map((c) =>
      c.id === ("cli_southern" as ClientId) ? { ...c, currency: "AUD" } : c,
    );
    const report = buildReport({ ...base, clients, entries: data.timeEntries });
    expect(report.byCurrency.map((t) => [t.currency, t.subtotalCents])).toEqual(
      [
        ["NZD", 365000],
        ["AUD", 191250],
      ],
    );
  });
});
