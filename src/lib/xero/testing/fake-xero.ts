/**
 * A pretend Xero, for tests. It handles the requests the app makes, in
 * the shapes Xero uses, and copies the Xero behaviour the app relies on:
 *
 *  - refresh tokens are single-use (using one twice fails: invalid_grant)
 *  - updating an invoice replaces its lines with exactly the ones sent
 *    (lines left out are deleted; lines without a LineItemID are new)
 *  - a repeated Idempotency-Key returns the first response unchanged
 *  - only draft invoices can be changed
 *
 * No imports, so Node can also run it directly as a local server for
 * browser tests (see XERO_TEST_SERVER_URL in lib/xero/config.ts).
 */

interface FakeContact {
  ContactID: string;
  Name: string;
  EmailAddress?: string;
  ContactStatus: string;
}

interface FakeLine {
  LineItemID: string;
  Description: string;
  Quantity: number;
  UnitAmount: number;
  AccountCode?: string;
  TaxType?: string;
  LineAmount: number;
}

interface FakeInvoice {
  InvoiceID: string;
  InvoiceNumber: string;
  Type: string;
  Status: string;
  Contact: { ContactID: string; Name: string };
  DateString: string;
  CurrencyCode: string;
  LineAmountTypes: string;
  Reference: string;
  LineItems: FakeLine[];
  Total: number;
}

export interface FakeXeroOptions {
  clientId?: string;
  clientSecret?: string;
  tenantId?: string;
  tenantName?: string;
}

export function createFakeXero(options: FakeXeroOptions = {}) {
  const clientId = options.clientId ?? "test-client";
  const clientSecret = options.clientSecret ?? "test-secret";
  const tenantId = options.tenantId ?? "tenant-1";
  let counter = 0;
  const id = (prefix: string) => `${prefix}-${++counter}`;

  const state = {
    tenantId,
    tenantName: options.tenantName ?? "Demo Company (NZ)",
    connected: true,
    codes: new Set<string>(),
    accessTokens: new Set<string>(),
    refreshTokens: new Set<string>(),
    contacts: [] as FakeContact[],
    invoices: [] as FakeInvoice[],
    idempotent: new Map<string, { status: number; body: unknown }>(),
    /** Every request: method and path (with query). */
    calls: [] as string[],
    /** Make the next API call fail with this status, once. */
    failNext: null as number | null,
    accounts: [
      { Code: "090", Name: "Bank", Class: "ASSET", Status: "ACTIVE" },
      { Code: "200", Name: "Sales", Class: "REVENUE", Status: "ACTIVE" },
      {
        Code: "260",
        Name: "Other Revenue",
        Class: "REVENUE",
        Status: "ACTIVE",
      },
    ],
    taxRates: [
      {
        Name: "15% GST on Income",
        TaxType: "OUTPUT2",
        ReportTaxType: "OUTPUT",
        Status: "ACTIVE",
        CanApplyToRevenue: true,
        EffectiveRate: 15,
      },
      {
        Name: "15% GST on Expenses",
        TaxType: "INPUT2",
        ReportTaxType: "INPUT",
        Status: "ACTIVE",
        CanApplyToRevenue: false,
        EffectiveRate: 15,
      },
      {
        Name: "Zero Rated",
        TaxType: "ZERORATEDOUTPUT",
        ReportTaxType: "ZERORATEDOUTPUT",
        Status: "ACTIVE",
        CanApplyToRevenue: true,
        EffectiveRate: 0,
      },
      {
        Name: "No GST",
        TaxType: "NONE",
        ReportTaxType: "NONE",
        Status: "ACTIVE",
        CanApplyToRevenue: true,
        EffectiveRate: 0,
      },
    ],
  };

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const validation = (message: string) =>
    json(
      {
        Type: "ValidationException",
        Message: "A validation exception occurred",
        Elements: [{ ValidationErrors: [{ Message: message }] }],
      },
      400,
    );

  function newTokens() {
    const eventId = id("auth-event");
    const payload = btoa(JSON.stringify({ authentication_event_id: eventId }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const accessToken = `header.${payload}.${id("sig")}`;
    const refreshToken = id("refresh");
    state.accessTokens.add(accessToken);
    state.refreshTokens.add(refreshToken);
    return { accessToken, refreshToken, eventId };
  }
  let lastEventId = "";

  const toLines = (lines: Partial<FakeLine>[], existing: FakeLine[]) =>
    lines.map((line): FakeLine => {
      const before = existing.find((l) => l.LineItemID === line.LineItemID);
      const merged = { ...before, ...line } as FakeLine;
      const quantity = Number(merged.Quantity ?? 1);
      const unit = Number(merged.UnitAmount ?? 0);
      return {
        ...merged,
        LineItemID: before ? before.LineItemID : id("line"),
        Quantity: quantity,
        UnitAmount: unit,
        LineAmount: Math.round(quantity * unit * 100) / 100,
      };
    });
  const total = (lines: FakeLine[]) =>
    Math.round(lines.reduce((s, l) => s + l.LineAmount, 0) * 100) / 100;

  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    state.calls.push(`${request.method} ${path}${url.search}`);

    // ─── Login ───
    if (path.endsWith("/authorize")) {
      const code = id("code");
      state.codes.add(code);
      const back = new URL(url.searchParams.get("redirect_uri") ?? "");
      back.searchParams.set("code", code);
      back.searchParams.set("state", url.searchParams.get("state") ?? "");
      return new Response(null, {
        status: 302,
        headers: { Location: back.toString() },
      });
    }
    if (path.endsWith("/token")) {
      const expected = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
      if (request.headers.get("Authorization") !== expected) {
        return json({ error: "invalid_client" }, 400);
      }
      const form = new URLSearchParams(await request.text());
      const grant = form.get("grant_type");
      if (grant === "authorization_code") {
        const code = form.get("code") ?? "";
        if (!state.codes.delete(code))
          return json({ error: "invalid_grant" }, 400);
        state.connected = true;
      } else if (grant === "refresh_token") {
        const old = form.get("refresh_token") ?? "";
        // Single-use: the old refresh token stops working.
        if (!state.refreshTokens.delete(old)) {
          return json({ error: "invalid_grant" }, 400);
        }
      } else {
        return json({ error: "unsupported_grant_type" }, 400);
      }
      const tokens = newTokens();
      lastEventId = tokens.eventId;
      return json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        expires_in: 1800,
        token_type: "Bearer",
      });
    }

    // Everything else needs a valid access token.
    const token = (request.headers.get("Authorization") ?? "").replace(
      /^Bearer /,
      "",
    );
    if (!state.accessTokens.has(token) || !state.connected) {
      return json({ Title: "Unauthorized", Status: 401 }, 401);
    }

    if (path.endsWith("/connections") && request.method === "GET") {
      return json(
        state.connected
          ? [
              {
                id: "connection-1",
                authEventId: lastEventId,
                tenantId: state.tenantId,
                tenantType: "ORGANISATION",
                tenantName: state.tenantName,
                updatedDateUtc: "2026-12-06T00:00:00",
              },
            ]
          : [],
      );
    }
    if (/\/connections\/[^/]+$/.test(path) && request.method === "DELETE") {
      state.connected = false;
      state.accessTokens.clear();
      state.refreshTokens.clear();
      return new Response(null, { status: 204 });
    }

    // ─── Accounting API ───
    if (request.headers.get("xero-tenant-id") !== state.tenantId) {
      return json({ Title: "Forbidden", Status: 403 }, 403);
    }
    if (state.failNext) {
      const status = state.failNext;
      state.failNext = null;
      return json({ Message: "Something went wrong" }, status);
    }
    const resource = path.split("/api.xro/2.0")[1] ?? "";
    const key = request.headers.get("Idempotency-Key");
    if (key && state.idempotent.has(key)) {
      const saved = state.idempotent.get(key)!;
      return json(saved.body, saved.status);
    }
    const remember = (response: Response, body: unknown) => {
      if (key) state.idempotent.set(key, { status: response.status, body });
      return response;
    };

    if (resource === "/Contacts" && request.method === "GET") {
      const term = (url.searchParams.get("searchTerm") ?? "").toLowerCase();
      return json({
        Contacts: state.contacts.filter((c) =>
          c.Name.toLowerCase().includes(term),
        ),
      });
    }
    if (resource === "/Contacts" && request.method === "POST") {
      const { Contacts } = (await request.json()) as {
        Contacts: FakeContact[];
      };
      const created = Contacts.map((c) => {
        if (
          state.contacts.some(
            (x) => x.Name.toLowerCase() === c.Name.toLowerCase(),
          )
        ) {
          return null;
        }
        const contact = {
          ...c,
          ContactID: id("contact"),
          ContactStatus: "ACTIVE",
        };
        state.contacts.push(contact);
        return contact;
      });
      if (created.includes(null))
        return validation(
          "The contact name is already assigned to another contact.",
        );
      return json({ Contacts: created });
    }
    if (resource === "/Accounts") return json({ Accounts: state.accounts });
    if (resource === "/TaxRates") return json({ TaxRates: state.taxRates });

    if (resource === "/Invoices" && request.method === "GET") {
      const contactIds = (url.searchParams.get("ContactIDs") ?? "")
        .split(",")
        .filter(Boolean);
      const statuses = (url.searchParams.get("Statuses") ?? "")
        .split(",")
        .filter(Boolean);
      return json({
        Invoices: state.invoices.filter(
          (i) =>
            (!contactIds.length || contactIds.includes(i.Contact.ContactID)) &&
            (!statuses.length || statuses.includes(i.Status)),
        ),
      });
    }
    if (resource === "/Invoices" && request.method === "PUT") {
      const { Invoices } = (await request.json()) as {
        Invoices: (Partial<FakeInvoice> & { Date: string })[];
      };
      const created = Invoices.map((input) => {
        const contact = state.contacts.find(
          (c) => c.ContactID === input.Contact?.ContactID,
        );
        const lines = toLines(input.LineItems ?? [], []);
        const invoice: FakeInvoice = {
          InvoiceID: id("invoice"),
          InvoiceNumber: `INV-${String(state.invoices.length + 1).padStart(4, "0")}`,
          Type: input.Type ?? "ACCREC",
          Status: input.Status ?? "DRAFT",
          Contact: {
            ContactID: contact?.ContactID ?? "",
            Name: contact?.Name ?? "",
          },
          DateString: `${input.Date}T00:00:00`,
          CurrencyCode: input.CurrencyCode ?? "NZD",
          LineAmountTypes: input.LineAmountTypes ?? "Exclusive",
          Reference: input.Reference ?? "",
          LineItems: lines,
          Total: total(lines),
        };
        state.invoices.push(invoice);
        return invoice;
      });
      const body = { Invoices: created };
      return remember(json(body), body);
    }
    const one = /^\/Invoices\/([^/]+)$/.exec(resource);
    if (one) {
      const invoice = state.invoices.find(
        (i) => i.InvoiceID === decodeURIComponent(one[1]),
      );
      if (!invoice) return json({ Message: "Not found" }, 404);
      if (request.method === "GET") return json({ Invoices: [invoice] });
      if (request.method === "POST") {
        if (invoice.Status !== "DRAFT") {
          return validation(
            "This document cannot be edited as it has been approved.",
          );
        }
        const { Invoices } = (await request.json()) as {
          Invoices: Partial<FakeInvoice>[];
        };
        // Xero replaces the lines with exactly the ones sent.
        if (Invoices[0].LineItems) {
          invoice.LineItems = toLines(Invoices[0].LineItems, invoice.LineItems);
          invoice.Total = total(invoice.LineItems);
        }
        const body = { Invoices: [invoice] };
        return remember(json(body), body);
      }
    }
    return json(
      { Message: `Fake Xero doesn't know ${request.method} ${path}` },
      404,
    );
  }

  return {
    state,
    handle,
    /** A fetch that goes to the pretend Xero. */
    fetch: ((input: RequestInfo | URL, init?: RequestInit) =>
      handle(new Request(input, init))) as typeof fetch,
    /** Adds a draft invoice someone made in Xero, with one line. */
    addDraft(contactName: string, extra: Partial<FakeInvoice> = {}) {
      let contact = state.contacts.find((c) => c.Name === contactName);
      if (!contact) {
        contact = {
          ContactID: id("contact"),
          Name: contactName,
          ContactStatus: "ACTIVE",
        };
        state.contacts.push(contact);
      }
      const lines = toLines(
        [
          {
            Description: "Materials (added in Xero)",
            Quantity: 1,
            UnitAmount: 50,
            AccountCode: "200",
            TaxType: "OUTPUT2",
          },
        ],
        [],
      );
      const invoice: FakeInvoice = {
        InvoiceID: id("invoice"),
        InvoiceNumber: `INV-${String(state.invoices.length + 1).padStart(4, "0")}`,
        Type: "ACCREC",
        Status: "DRAFT",
        Contact: { ContactID: contact.ContactID, Name: contact.Name },
        DateString: "2026-12-01T00:00:00",
        CurrencyCode: "NZD",
        LineAmountTypes: "Exclusive",
        Reference: "",
        LineItems: lines,
        Total: total(lines),
        ...extra,
      };
      state.invoices.push(invoice);
      return invoice;
    },
  };
}

export type FakeXero = ReturnType<typeof createFakeXero>;
