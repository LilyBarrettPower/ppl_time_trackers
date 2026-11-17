import { beforeEach, describe, expect, it } from "vitest";
import type {
  ClientId,
  JobId,
  MemberId,
  OrganisationId,
  TimeEntryId,
} from "@/types/domain";
import type {
  ClientInput,
  JobInput,
  Repositories,
  TimeEntryInput,
} from "../repositories";
import { createSampleRepositories } from "./sample-repositories";
import { createSampleData } from "./seed";

const ORG = "org_demo" as OrganisationId;
const OTHER_ORG = "org_other" as OrganisationId;
const HARBOUR = "cli_harbour" as ClientId;

const input: ClientInput = {
  name: "Kauri Design Studio",
  contactName: null,
  email: null,
  phone: null,
  address: null,
  notes: null,
  currency: "NZD",
  gstApplies: true,
  defaultHourlyRateCents: 12000,
  defaultDayRateCents: null,
};

let repo: Repositories;

beforeEach(() => {
  // A fresh copy of the data and a fixed clock/ID for every test, so tests
  // can't affect each other and results are predictable.
  let n = 0;
  repo = createSampleRepositories(createSampleData(), {
    now: () => new Date("2026-11-17T00:00:00.000Z"),
    newId: () => `new_${++n}`,
  });
});

describe("clients.list", () => {
  it("returns active clients sorted by name", async () => {
    const names = (await repo.clients.list(ORG)).map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).toContain("Harbour Software Ltd");
  });

  it("filters by archived status", async () => {
    await repo.clients.setArchived(ORG, HARBOUR, true);
    const active = await repo.clients.list(ORG);
    const archived = await repo.clients.list(ORG, { status: "archived" });
    const all = await repo.clients.list(ORG, { status: "all" });

    expect(active.map((c) => c.id)).not.toContain(HARBOUR);
    expect(archived.map((c) => c.id)).toEqual([HARBOUR]);
    expect(all).toHaveLength(active.length + 1);
  });

  it("never returns another organisation's clients", async () => {
    expect(await repo.clients.list(OTHER_ORG, { status: "all" })).toEqual([]);
  });
});

describe("clients.get", () => {
  it("finds a client in the organisation", async () => {
    expect((await repo.clients.get(ORG, HARBOUR))?.name).toBe(
      "Harbour Software Ltd",
    );
  });

  it("returns null for another organisation (no data leaks)", async () => {
    expect(await repo.clients.get(OTHER_ORG, HARBOUR)).toBeNull();
  });

  it("returns a copy, so changing it doesn't change the stored data", async () => {
    const client = (await repo.clients.get(ORG, HARBOUR))!;
    client.name = "Changed";
    expect((await repo.clients.get(ORG, HARBOUR))!.name).toBe(
      "Harbour Software Ltd",
    );
  });
});

describe("clients.create", () => {
  it("adds system fields and stores the client", async () => {
    const created = await repo.clients.create(ORG, input);
    expect(created).toEqual({
      ...input,
      id: "new_1",
      organisationId: ORG,
      archived: false,
      createdAt: "2026-11-17T00:00:00.000Z",
      updatedAt: "2026-11-17T00:00:00.000Z",
    });
    expect(await repo.clients.get(ORG, created.id)).toEqual(created);
  });
});

describe("clients.update", () => {
  it("updates fields and the updatedAt timestamp", async () => {
    const updated = await repo.clients.update(ORG, HARBOUR, input);
    expect(updated).toMatchObject({
      id: HARBOUR,
      name: "Kauri Design Studio",
      updatedAt: "2026-11-17T00:00:00.000Z",
      createdAt: "2026-11-01T00:00:00.000Z", // unchanged
    });
  });

  it("refuses to update another organisation's client", async () => {
    expect(await repo.clients.update(OTHER_ORG, HARBOUR, input)).toBeNull();
    expect((await repo.clients.get(ORG, HARBOUR))!.name).toBe(
      "Harbour Software Ltd",
    );
  });

  it("returns null for an unknown client", async () => {
    expect(
      await repo.clients.update(ORG, "nope" as ClientId, input),
    ).toBeNull();
  });
});

describe("jobs and time entries", () => {
  it("filters jobs by client", async () => {
    const jobs = await repo.jobs.list(ORG, { clientId: HARBOUR });
    expect(jobs.map((j) => j.id).sort()).toEqual(["job_portal", "job_support"]);
  });

  it("returns time entries newest first, optionally filtered by job", async () => {
    const all = await repo.timeEntries.list(ORG);
    const dates = all.map((e) => e.date);
    expect(dates).toEqual([...dates].sort().reverse());

    const jobs = await repo.jobs.list(ORG, { clientId: HARBOUR });
    const harbour = await repo.timeEntries.list(ORG, {
      jobIds: jobs.map((j) => j.id),
    });
    expect(harbour).toHaveLength(6);
  });
});

describe("beforeRead hook", () => {
  it("runs before reads but not writes", async () => {
    let reads = 0;
    const r = createSampleRepositories(createSampleData(), {
      beforeRead: async () => {
        reads++;
      },
    });
    await r.clients.list(ORG);
    await r.clients.get(ORG, HARBOUR);
    await r.clients.create(ORG, input);
    expect(reads).toBe(2);
  });
});

describe("jobs", () => {
  const jobInput: JobInput = {
    clientId: HARBOUR,
    name: "Mobile app",
    description: null,
    status: "active",
    billingType: "day",
    hourlyRateCents: null,
    dayRateCents: 90000,
    fixedPriceCents: null,
    budgetCents: null,
  };

  it("lists jobs sorted by name, filtered by status", async () => {
    const names = (await repo.jobs.list(ORG)).map((j) => j.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    const completed = await repo.jobs.list(ORG, { status: "completed" });
    expect(completed.map((j) => j.id)).toEqual(["job_website"]);
  });

  it("creates and fetches a job", async () => {
    const created = await repo.jobs.create(ORG, jobInput);
    expect(created).toMatchObject({
      ...jobInput,
      id: "new_1",
      organisationId: ORG,
    });
    expect(await repo.jobs.get(ORG, created.id)).toEqual(created);
  });

  it("updates a job, keeping createdAt", async () => {
    const updated = await repo.jobs.update(ORG, "job_portal" as JobId, {
      ...jobInput,
      status: "on_hold",
    });
    expect(updated).toMatchObject({
      status: "on_hold",
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-17T00:00:00.000Z",
    });
  });

  it("keeps jobs invisible to other organisations", async () => {
    expect(await repo.jobs.get(OTHER_ORG, "job_portal" as JobId)).toBeNull();
    expect(
      await repo.jobs.update(OTHER_ORG, "job_portal" as JobId, jobInput),
    ).toBeNull();
    expect(await repo.jobs.list(OTHER_ORG)).toEqual([]);
  });
});

describe("time entries", () => {
  const SAM = "mem_sam" as MemberId;
  const entryInput: TimeEntryInput = {
    jobId: "job_portal" as JobId,
    memberId: SAM,
    date: "2026-11-17",
    startTime: null,
    endTime: null,
    durationMinutes: 60,
    description: "",
    billable: true,
    billingType: "hourly",
    rateCents: 16000,
    hoursPerDay: null,
  };

  it("filters by member and inclusive date range", async () => {
    const sams = await repo.timeEntries.list(ORG, { memberId: SAM });
    expect(sams.every((e) => e.memberId === SAM)).toBe(true);

    const week = await repo.timeEntries.list(ORG, {
      from: "2026-11-09",
      to: "2026-11-15",
    });
    expect(week.map((e) => e.date).sort()).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
    ]);
  });

  it("creates, updates and deletes an entry", async () => {
    const created = await repo.timeEntries.create(ORG, entryInput);
    expect(created).toMatchObject({
      ...entryInput,
      id: "new_1",
      organisationId: ORG,
    });

    const updated = await repo.timeEntries.update(ORG, created.id, {
      ...entryInput,
      durationMinutes: 90,
    });
    expect(updated?.durationMinutes).toBe(90);

    expect(await repo.timeEntries.delete(ORG, created.id)).toBe(true);
    expect(await repo.timeEntries.get(ORG, created.id)).toBeNull();
    expect(await repo.timeEntries.delete(ORG, created.id)).toBe(false);
  });

  it("keeps entries invisible to other organisations", async () => {
    const id = "te_01" as TimeEntryId;
    expect(await repo.timeEntries.get(OTHER_ORG, id)).toBeNull();
    expect(await repo.timeEntries.update(OTHER_ORG, id, entryInput)).toBeNull();
    expect(await repo.timeEntries.delete(OTHER_ORG, id)).toBe(false);
    expect(await repo.timeEntries.get(ORG, id)).not.toBeNull();
  });
});

describe("timers", () => {
  const ALEX = "mem_alex" as MemberId;
  const timer = {
    memberId: ALEX,
    jobId: "job_portal" as JobId,
    description: "Coding",
    startedAt: "2026-11-17T00:00:00.000Z",
  };

  it("starts, reads and clears a member's timer", async () => {
    expect(await repo.timers.get(ORG, ALEX)).toBeNull();
    await repo.timers.start(ORG, timer);
    expect(await repo.timers.get(ORG, ALEX)).toEqual({
      ...timer,
      organisationId: ORG,
    });
    await repo.timers.clear(ORG, ALEX);
    expect(await repo.timers.get(ORG, ALEX)).toBeNull();
  });

  it("allows only one timer per member (starting replaces)", async () => {
    await repo.timers.start(ORG, timer);
    await repo.timers.start(ORG, { ...timer, jobId: "job_support" as JobId });
    expect((await repo.timers.get(ORG, ALEX))?.jobId).toBe("job_support");
  });

  it("keeps timers separate per organisation and member", async () => {
    await repo.timers.start(ORG, timer);
    expect(await repo.timers.get(OTHER_ORG, ALEX)).toBeNull();
    expect(await repo.timers.get(ORG, "mem_sam" as MemberId)).toBeNull();
  });
});

describe("organisation settings", () => {
  it("updates settings for its own organisation only", async () => {
    const before = await repo.organisations.get(ORG);
    const input = { ...before!, name: "Renamed Ltd", hoursPerDay: 7.5 };
    expect(await repo.organisations.update(OTHER_ORG, input)).toBeNull();
    const updated = await repo.organisations.update(ORG, input);
    expect(updated?.name).toBe("Renamed Ltd");
    expect((await repo.organisations.get(ORG))?.hoursPerDay).toBe(7.5);
  });
});

describe("members", () => {
  const ALEX = "mem_alex" as MemberId;

  it("lists members sorted by name, scoped to the organisation", async () => {
    const names = (await repo.members.list(ORG)).map((m) => m.name);
    expect(names).toEqual(["Alex Morgan", "Sam Taylor"]);
    expect(await repo.members.list(OTHER_ORG)).toEqual([]);
  });

  it("creates active members", async () => {
    const created = await repo.members.create(ORG, {
      name: "Riley Chen",
      email: "riley@example.com",
      role: "admin",
    });
    expect(created).toMatchObject({ id: "new_1", active: true, role: "admin" });
    expect(await repo.members.get(ORG, created.id)).toEqual(created);
  });

  it("updates and deactivates within the organisation only", async () => {
    const input = {
      name: "Alex M",
      email: "alex@example.com",
      role: "owner" as const,
    };
    expect(await repo.members.update(OTHER_ORG, ALEX, input)).toBeNull();
    expect((await repo.members.update(ORG, ALEX, input))?.name).toBe("Alex M");

    expect(await repo.members.setActive(OTHER_ORG, ALEX, false)).toBeNull();
    expect((await repo.members.setActive(ORG, ALEX, false))?.active).toBe(
      false,
    );
    // Deactivated members are still listed: their time stays in reports.
    expect((await repo.members.list(ORG)).map((m) => m.id)).toContain(ALEX);
  });
});
