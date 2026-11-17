import { describe, expect, it } from "vitest";
import { createSampleData } from "@/lib/data/sample/seed";
import type { JobId } from "@/types/domain";
import { groupBy, summariseClient } from "./reporting";

describe("groupBy", () => {
  it("groups items by key, preserving order", () => {
    const grouped = groupBy(["apple", "avocado", "banana"], (s) => s[0]);
    expect(grouped.get("a")).toEqual(["apple", "avocado"]);
    expect(grouped.get("b")).toEqual(["banana"]);
  });
});

describe("summariseClient", () => {
  const data = createSampleData();
  const client = (id: string) => data.clients.find((c) => c.id === id)!;

  it("totals a client's jobs with GST (figures checked by hand in Stage 2)", () => {
    const summary = summariseClient(
      data.organisation,
      client("cli_harbour"),
      data.jobs,
      data.timeEntries,
    );
    expect(summary.jobCount).toBe(2);
    expect(summary.activeJobCount).toBe(2);
    expect(summary.totals).toEqual({
      subtotalCents: 336500,
      gstCents: 50475,
      totalCents: 386975,
      gstRateBps: 1500,
    });
    expect(summary.jobs.get("job_portal" as JobId)?.amountCents).toBe(284000);
  });

  it("counts completed jobs but not as active", () => {
    const summary = summariseClient(
      data.organisation,
      client("cli_greenleaf"),
      data.jobs,
      data.timeEntries,
    );
    expect(summary.jobCount).toBe(1);
    expect(summary.activeJobCount).toBe(0);
  });

  it("applies no GST for zero-rated clients", () => {
    const summary = summariseClient(
      data.organisation,
      client("cli_pacific"),
      data.jobs,
      data.timeEntries,
    );
    expect(summary.totals.gstCents).toBe(0);
  });

  it("returns zeros for a client with no jobs", () => {
    const summary = summariseClient(
      data.organisation,
      { id: "cli_new" as never, gstApplies: true },
      data.jobs,
      data.timeEntries,
    );
    expect(summary).toMatchObject({ jobCount: 0, totalMinutes: 0 });
    expect(summary.totals.totalCents).toBe(0);
  });
});
