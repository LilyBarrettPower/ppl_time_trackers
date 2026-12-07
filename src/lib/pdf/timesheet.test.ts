import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { JobPart, MemberId, TimeEntry } from "@/types/domain";
import { renderJobTimesheet } from "./job-timesheet";
import {
  timesheetFilename,
  timesheetTotals,
  toTimesheetEntries,
  toTimesheetParts,
} from "./timesheet-data";

const entry = (over: Partial<TimeEntry>): TimeEntry =>
  ({
    memberId: "m1",
    date: "2026-11-17",
    startTime: null,
    endTime: null,
    durationMinutes: 60,
    description: "Work",
    billable: true,
    billingType: "hourly",
    rateCents: 14000,
    hoursPerDay: null,
    createdAt: "2026-11-17T00:00:00Z",
    ...over,
  }) as TimeEntry;
const names = new Map([["m1", "Alex Morgan"]]);

describe("toTimesheetEntries", () => {
  it("sorts oldest first, then by start time", () => {
    const rows = toTimesheetEntries(
      [
        entry({ date: "2026-11-18" }),
        entry({ startTime: "13:00", endTime: "14:00" }),
        entry({ startTime: "09:00", endTime: "10:00" }),
      ],
      names,
    );
    expect(rows.map((r) => [r.date, r.startTime])).toEqual([
      ["2026-11-17", "09:00"],
      ["2026-11-17", "13:00"],
      ["2026-11-18", null],
    ]);
  });

  it("keeps same-day entries without times in the order they were logged", () => {
    const rows = toTimesheetEntries(
      [
        entry({ description: "Second", createdAt: "2026-11-17T05:00:00Z" }),
        entry({ description: "First", createdAt: "2026-11-17T01:00:00Z" }),
      ],
      names,
    );
    expect(rows.map((r) => r.description)).toEqual(["First", "Second"]);
  });

  it("names the person and leaves rates out", () => {
    const [known, unknown] = toTimesheetEntries(
      [entry({}), entry({ memberId: "gone" as MemberId })],
      names,
    );
    expect(known.memberName).toBe("Alex Morgan");
    expect(unknown.memberName).toBe("Unknown");
    expect(known).not.toHaveProperty("rateCents");
  });
});

describe("timesheetTotals", () => {
  const rows = (...list: Partial<TimeEntry>[]) =>
    toTimesheetEntries(list.map(entry), names);

  it("gives one total when everything is billable", () => {
    expect(timesheetTotals(rows({}, { durationMinutes: 30 }))).toEqual([
      { label: "Total", minutes: 90 },
    ]);
  });

  it("splits the total when some time isn't billable", () => {
    expect(
      timesheetTotals(rows({}, { durationMinutes: 30, billable: false })),
    ).toEqual([
      { label: "Billable", minutes: 60 },
      { label: "Non-billable", minutes: 30 },
      { label: "Total", minutes: 90 },
    ]);
  });
});

describe("timesheetFilename", () => {
  it("makes a safe file name", () => {
    expect(timesheetFilename("Kaitiāki / Phase 2", "2026-11-23")).toBe(
      "kaitiaki-phase-2-timesheet-2026-11-23.pdf",
    );
    expect(timesheetFilename("///", "2026-11-23")).toBe(
      "job-timesheet-2026-11-23.pdf",
    );
  });
});

describe("renderJobTimesheet", () => {
  const font = (name: string) =>
    readFileSync(`public/fonts/${name}.ttf`, "base64");

  it("spreads long timesheets over several pages", () => {
    const doc = renderJobTimesheet(
      {
        organisationName: "Power Ltd",
        clientName: "Māori Arts Trust",
        jobName: "Website",
        exportedOn: "2026-11-23",
        parts: [],
        currency: "NZD",
        pricesExclGst: true,
        entries: toTimesheetEntries(
          Array.from({ length: 80 }, () =>
            entry({ description: "Long description. ".repeat(20) }),
          ),
          names,
        ),
      },
      { regular: font("Geist-Regular"), semiBold: font("Geist-SemiBold") },
    );
    expect(doc.getNumberOfPages()).toBeGreaterThan(3);
    const bytes = new Uint8Array(doc.output("arraybuffer"));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});

const part = (over: Partial<JobPart>): JobPart =>
  ({
    name: "Office chairs",
    quantity: 6,
    costCents: 28750,
    costIncludesGst: true,
    sellCents: 32000,
    sellIncludesGst: false,
    gstRateBps: 1500,
    ...over,
  }) as JobPart;

describe("parts in the PDF", () => {
  it("carries each part's totals and margin, excl. GST", () => {
    expect(toTimesheetParts([part({})])).toEqual([
      {
        name: "Office chairs",
        quantity: 6,
        costCents: 150000,
        sellCents: 192000,
        profitCents: 42000,
        marginBps: 2188,
      },
    ]);
  });

  it("draws a PDF with parts, with or without time", () => {
    const font = (name: string) =>
      readFileSync(`public/fonts/${name}.ttf`, "base64");
    const fonts = {
      regular: font("Geist-Regular"),
      semiBold: font("Geist-SemiBold"),
    };
    const base = {
      organisationName: "Power Ltd",
      clientName: "Southern Building Co",
      jobName: "Fit-out",
      exportedOn: "2026-12-07",
      currency: "NZD",
      pricesExclGst: true,
      parts: toTimesheetParts([
        part({}),
        part({ name: "Screws", costCents: 0, sellCents: 0 }),
      ]),
    };
    const partsOnly = renderJobTimesheet({ ...base, entries: [] }, fonts);
    expect(partsOnly.getNumberOfPages()).toBe(1);
    const both = renderJobTimesheet(
      { ...base, entries: toTimesheetEntries([entry({})], names) },
      fonts,
    );
    const bytes = new Uint8Array(both.output("arraybuffer"));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
