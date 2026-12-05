import { beforeEach, describe, expect, it } from "vitest";
import type {
  JobId,
  MemberId,
  OrganisationId,
  TimeEntry,
  TimeEntryId,
  XeroConnection,
} from "@/types/domain";
import {
  authorizeUrl,
  createXeroApi,
  exchangeCode,
  listConnections,
  pickTenant,
  XeroError,
} from "./api";
import type { XeroSettings } from "./config";
import {
  chooseAccountCode,
  chooseTaxType,
  entryLine,
  fixedPriceLine,
} from "./invoice-lines";
import { listDrafts, planSend, sendToXero, type SendPlan } from "./send";
import { createFakeXero, type FakeXero } from "./testing/fake-xero";

const settings: XeroSettings = {
  clientId: "test-client",
  clientSecret: "test-secret",
  urls: {
    authorize: "https://xero.test/authorize",
    token: "https://xero.test/token",
    connections: "https://xero.test/connections",
    api: "https://xero.test/api.xro/2.0",
  },
};

let n = 0;
const entry = (over: Partial<TimeEntry> = {}): TimeEntry => ({
  id: `te_${++n}` as TimeEntryId,
  organisationId: "org" as OrganisationId,
  jobId: "job_1" as JobId,
  memberId: "mem" as MemberId,
  date: "2026-11-12",
  startTime: null,
  endTime: null,
  durationMinutes: 120,
  description: "After-hours server fix",
  billable: true,
  billingType: "hourly",
  rateCents: 21000,
  hoursPerDay: null,
  createdAt: `2026-11-12T00:00:0${n % 10}.000Z`,
  updatedAt: "2026-11-12T00:00:00.000Z",
  ...over,
});
const coding = { accountCode: "200", taxType: "OUTPUT2" };

// ─── Invoice lines ──────────────────────────────────────────────────────────

describe("invoice lines", () => {
  it("bills hourly time in hours at the entry's rate", () => {
    expect(entryLine(entry(), coding)).toEqual({
      Description: "Thu, 12 Nov 2026 – After-hours server fix",
      Quantity: 2,
      UnitAmount: 210,
      AccountCode: "200",
      TaxType: "OUTPUT2",
    });
    expect(entryLine(entry({ durationMinutes: 50 }), coding).Quantity).toBe(
      0.8333,
    );
  });

  it("bills day-rate time in days", () => {
    const line = entryLine(
      entry({
        billingType: "day",
        rateCents: 85000,
        hoursPerDay: 8,
        durationMinutes: 360,
      }),
      coding,
    );
    expect(line).toMatchObject({ Quantity: 0.75, UnitAmount: 850 });
    expect(line.Description).toContain("(6h)");
  });

  it("shows non-billable time and fixed-price time at $0", () => {
    expect(entryLine(entry({ billable: false }), coding)).toMatchObject({
      Description: "Thu, 12 Nov 2026 – After-hours server fix (no charge)",
      Quantity: 2,
      UnitAmount: 0,
    });
    expect(
      entryLine(entry({ billingType: "fixed", rateCents: null }), coding),
    ).toMatchObject({ UnitAmount: 0 });
  });

  it("puts a fixed price on one line", () => {
    expect(
      fixedPriceLine(
        { name: "Payments API", fixedPriceCents: 1_200_000 },
        coding,
      ),
    ).toEqual({
      Description: "Payments API – fixed price",
      Quantity: 1,
      UnitAmount: 12000,
      AccountCode: "200",
      TaxType: "OUTPUT2",
    });
  });

  it("leaves the account and tax to Xero when they're unknown", () => {
    const line = entryLine(entry(), {});
    expect(line).not.toHaveProperty("AccountCode");
    expect(line).not.toHaveProperty("TaxType");
  });
});

describe("choosing the account and tax rate", () => {
  const fake = createFakeXero();
  const org = { gstRegistered: true, gstRateBps: 1500 };

  it("uses the Sales account (200), else the first income account", () => {
    expect(chooseAccountCode(fake.state.accounts)).toBe("200");
    expect(
      chooseAccountCode([
        { Code: "090", Class: "ASSET" },
        { Code: "210", Class: "REVENUE", Status: "ACTIVE" },
      ]),
    ).toBe("210");
    expect(chooseAccountCode([])).toBeUndefined();
  });

  it("picks GST on income, zero-rated, or no GST", () => {
    const rates = fake.state.taxRates;
    expect(
      chooseTaxType({ organisation: org, client: { gstApplies: true } }, rates),
    ).toBe("OUTPUT2");
    expect(
      chooseTaxType(
        { organisation: org, client: { gstApplies: false } },
        rates,
      ),
    ).toBe("ZERORATEDOUTPUT");
    expect(
      chooseTaxType(
        {
          organisation: { ...org, gstRegistered: false },
          client: { gstApplies: true },
        },
        rates,
      ),
    ).toBe("NONE");
  });

  it("falls back to a matching rate when the usual codes aren't there", () => {
    const rates = [
      {
        TaxType: "TAX001",
        ReportTaxType: "OUTPUT",
        Status: "ACTIVE",
        EffectiveRate: "15.0000",
      },
      {
        TaxType: "TAX002",
        ReportTaxType: "ZERORATEDOUTPUT",
        Status: "ACTIVE",
        EffectiveRate: "0",
      },
    ];
    expect(
      chooseTaxType({ organisation: org, client: { gstApplies: true } }, rates),
    ).toBe("TAX001");
    expect(
      chooseTaxType(
        { organisation: org, client: { gstApplies: false } },
        rates,
      ),
    ).toBe("TAX002");
    expect(
      chooseTaxType({ organisation: org, client: { gstApplies: true } }, []),
    ).toBeUndefined();
  });
});

describe("planSend", () => {
  const job = {
    id: "job_1" as JobId,
    billingType: "hourly" as const,
    fixedPriceCents: null,
  };

  it("sends only entries not already sent, oldest first", () => {
    const a = entry({ date: "2026-11-20" });
    const b = entry({ date: "2026-11-02" });
    const c = entry({ date: "2026-11-10" });
    const plan = planSend(
      job,
      [a, b, c],
      [{ timeEntryId: c.id, jobId: job.id }],
    );
    expect(plan.entries.map((e) => e.id)).toEqual([b.id, a.id]);
    expect(plan.includeFixedPrice).toBe(false);
  });

  it("sends a fixed price once", () => {
    const fixed = {
      ...job,
      billingType: "fixed" as const,
      fixedPriceCents: 100000,
    };
    expect(planSend(fixed, [], []).includeFixedPrice).toBe(true);
    expect(
      planSend(fixed, [], [{ timeEntryId: null, jobId: job.id }])
        .includeFixedPrice,
    ).toBe(false);
  });
});

// ─── Login and API client ───────────────────────────────────────────────────

describe("logging in to Xero", () => {
  it("builds the consent link", () => {
    const url = new URL(
      authorizeUrl(settings, {
        redirectUri: "https://app.test/cb",
        state: "abc",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://xero.test/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "test-client",
      redirect_uri: "https://app.test/cb",
      scope:
        "offline_access accounting.invoices accounting.contacts accounting.settings.read",
      state: "abc",
    });
  });

  it("swaps the code for tokens and finds the organisation from this login", async () => {
    const fake = createFakeXero();
    const back = await fake.handle(
      new Request(
        authorizeUrl(settings, {
          redirectUri: "https://app.test/cb",
          state: "s",
        }),
      ),
    );
    const code = new URL(back.headers.get("Location")!).searchParams.get(
      "code",
    )!;
    const now = new Date("2026-12-06T00:00:00Z");
    const tokens = await exchangeCode(
      settings,
      { code, redirectUri: "https://app.test/cb" },
      fake.fetch,
      now,
    );
    expect(tokens.expiresAt.toISOString()).toBe("2026-12-06T00:30:00.000Z");
    const connections = await listConnections(
      settings,
      tokens.accessToken,
      fake.fetch,
    );
    expect(pickTenant(connections, tokens.accessToken)?.tenantName).toBe(
      "Demo Company (NZ)",
    );
    // A code works once.
    await expect(
      exchangeCode(
        settings,
        { code, redirectUri: "https://app.test/cb" },
        fake.fetch,
      ),
    ).rejects.toThrow(XeroError);
  });
});

/** A connected pretend Xero, and an API client for it. */
async function connect(
  fake: FakeXero,
  accessTokenExpiresAt = "2099-01-01T00:00:00.000Z",
) {
  const back = await fake.handle(
    new Request(
      authorizeUrl(settings, {
        redirectUri: "https://app.test/cb",
        state: "s",
      }),
    ),
  );
  const code = new URL(back.headers.get("Location")!).searchParams.get("code")!;
  const tokens = await exchangeCode(
    settings,
    { code, redirectUri: "https://app.test/cb" },
    fake.fetch,
  );
  const saved: XeroConnection[] = [];
  const connection: XeroConnection = {
    organisationId: "org" as OrganisationId,
    tenantId: fake.state.tenantId,
    tenantName: fake.state.tenantName,
    connectionId: "connection-1",
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt,
    connectedBy: "mem" as MemberId,
    connectedAt: "2026-12-06T00:00:00.000Z",
  };
  const api = createXeroApi({
    settings,
    connection,
    save: async (c) => void saved.push(c),
    fetchImpl: fake.fetch,
  });
  return { api, saved, connection };
}

describe("the API client", () => {
  it("refreshes an expired access token and saves the new single-use refresh token", async () => {
    const fake = createFakeXero();
    const { api, saved, connection } = await connect(
      fake,
      "2000-01-01T00:00:00.000Z",
    );
    await api.get("/Accounts");
    expect(saved).toHaveLength(1);
    expect(saved[0].refreshToken).not.toBe(connection.refreshToken);
    // The old refresh token is now useless; the saved one works.
    expect(fake.state.refreshTokens.has(connection.refreshToken)).toBe(false);
    expect(fake.state.refreshTokens.has(saved[0].refreshToken)).toBe(true);
    // Still fresh: no second refresh.
    await api.get("/TaxRates");
    expect(saved).toHaveLength(1);
  });

  it("asks to reconnect when Xero access has gone", async () => {
    const fake = createFakeXero();
    const { api } = await connect(fake);
    fake.state.connected = false;
    await expect(api.get("/Accounts")).rejects.toMatchObject({
      reconnect: true,
    });
  });

  it("passes on Xero's validation messages", async () => {
    const fake = createFakeXero();
    const { api } = await connect(fake);
    const draft = fake.addDraft("Harbour Software Ltd", {
      Status: "AUTHORISED",
    });
    await expect(
      api.send("POST", `/Invoices/${draft.InvoiceID}`, {
        Invoices: [{ LineItems: [] }],
      }),
    ).rejects.toThrow(
      "Xero said: This document cannot be edited as it has been approved.",
    );
  });
});

// ─── Sending a job ──────────────────────────────────────────────────────────

describe("sending a job to Xero", () => {
  let fake: FakeXero;
  let api: Awaited<ReturnType<typeof connect>>["api"];
  const organisation = { gstRegistered: true, gstRateBps: 1500 };
  const client = {
    name: "Harbour Software Ltd",
    email: "accounts@harbour.example.com",
    currency: "NZD",
    gstApplies: true,
  };
  const job = {
    id: "job_1" as JobId,
    name: "Monthly support",
    fixedPriceCents: null,
  };
  const plan = (entries: TimeEntry[], includeFixedPrice = false): SendPlan => ({
    entries,
    includeFixedPrice,
  });

  beforeEach(async () => {
    fake = createFakeXero();
    ({ api } = await connect(fake));
  });

  it("creates the contact and a new draft invoice, excl. GST", async () => {
    const result = await sendToXero({
      api,
      organisation,
      client,
      job,
      plan: plan([entry(), entry({ billable: false, durationMinutes: 30 })]),
      target: { invoiceId: null },
      today: "2026-12-06",
    });
    expect(result.invoiceNumber).toBe("INV-0001");
    expect(fake.state.contacts).toMatchObject([
      {
        Name: "Harbour Software Ltd",
        EmailAddress: "accounts@harbour.example.com",
      },
    ]);
    const [invoice] = fake.state.invoices;
    expect(invoice).toMatchObject({
      Type: "ACCREC",
      Status: "DRAFT",
      LineAmountTypes: "Exclusive",
      CurrencyCode: "NZD",
      Reference: "Monthly support",
      DateString: "2026-12-06T00:00:00",
      Total: 420,
    });
    expect(
      invoice.LineItems.map((l) => [
        l.Quantity,
        l.UnitAmount,
        l.AccountCode,
        l.TaxType,
      ]),
    ).toEqual([
      [2, 210, "200", "OUTPUT2"],
      [0.5, 0, "200", "OUTPUT2"],
    ]);
  });

  it("reuses an existing contact, matching the name regardless of case", async () => {
    fake.addDraft("HARBOUR software ltd");
    await sendToXero({
      api,
      organisation,
      client,
      job,
      plan: plan([entry()]),
      target: { invoiceId: null },
      today: "2026-12-06",
    });
    expect(fake.state.contacts).toHaveLength(1);
  });

  it("lists the client's drafts, and adds to one while keeping its lines", async () => {
    const draft = fake.addDraft("Harbour Software Ltd");
    const { drafts } = await listDrafts(api, client);
    expect(drafts).toEqual([
      expect.objectContaining({
        invoiceId: draft.InvoiceID,
        invoiceNumber: draft.InvoiceNumber,
        total: 50,
      }),
    ]);
    await sendToXero({
      api,
      organisation,
      client,
      job,
      plan: plan([entry()]),
      target: { invoiceId: draft.InvoiceID },
      today: "2026-12-06",
    });
    const updated = fake.state.invoices.find(
      (i) => i.InvoiceID === draft.InvoiceID,
    )!;
    expect(updated.LineItems.map((l) => l.Description)).toEqual([
      "Materials (added in Xero)",
      "Thu, 12 Nov 2026 – After-hours server fix",
    ]);
    expect(updated.Total).toBe(470);
  });

  it("refuses drafts it can't safely add to", async () => {
    const send = (invoiceId: string) =>
      sendToXero({
        api,
        organisation,
        client,
        job,
        plan: plan([entry()]),
        target: { invoiceId },
        today: "2026-12-06",
      });
    const approved = fake.addDraft("Harbour Software Ltd", {
      Status: "AUTHORISED",
    });
    await expect(send(approved.InvoiceID)).rejects.toThrow(/no longer a draft/);
    const inclusive = fake.addDraft("Harbour Software Ltd", {
      LineAmountTypes: "Inclusive",
    });
    await expect(send(inclusive.InvoiceID)).rejects.toThrow(/including GST/);
    const usd = fake.addDraft("Harbour Software Ltd", { CurrencyCode: "USD" });
    await expect(send(usd.InvoiceID)).rejects.toThrow(/in USD/);
    const other = fake.addDraft("Someone Else Ltd");
    await expect(send(other.InvoiceID)).rejects.toThrow(/different contact/);
  });

  it("doesn't create a second invoice if the same send is repeated", async () => {
    const same = plan([entry()]);
    const args = {
      api,
      organisation,
      client,
      job,
      plan: same,
      target: { invoiceId: null },
      today: "2026-12-06",
    } as const;
    const first = await sendToXero(args);
    const second = await sendToXero(args);
    expect(second.invoiceId).toBe(first.invoiceId);
    expect(fake.state.invoices).toHaveLength(1);
  });

  it("zero-rates overseas clients and adds a fixed price line", async () => {
    await sendToXero({
      api,
      organisation,
      client: { ...client, name: "Pacific Ventures", gstApplies: false },
      job: { ...job, name: "Payments API", fixedPriceCents: 1_200_000 },
      plan: plan([entry({ billingType: "fixed", rateCents: null })], true),
      target: { invoiceId: null },
      today: "2026-12-06",
    });
    const [invoice] = fake.state.invoices;
    expect(
      invoice.LineItems.map((l) => [l.Description, l.UnitAmount, l.TaxType]),
    ).toEqual([
      ["Payments API – fixed price", 12000, "ZERORATEDOUTPUT"],
      ["Thu, 12 Nov 2026 – After-hours server fix", 0, "ZERORATEDOUTPUT"],
    ]);
  });

  it("refuses to send nothing", async () => {
    await expect(
      sendToXero({
        api,
        organisation,
        client,
        job,
        plan: plan([]),
        target: { invoiceId: null },
        today: "2026-12-06",
      }),
    ).rejects.toThrow(/nothing new/);
  });
});
