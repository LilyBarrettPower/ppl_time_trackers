/**
 * Sending a job to a Xero invoice: work out what hasn't been sent yet,
 * find (or add) the client as a Xero contact, then add the lines to a new
 * draft invoice or to one of the client's existing drafts.
 */
import type {
  Client,
  ISODate,
  Job,
  Organisation,
  TimeEntry,
  XeroExport,
} from "@/types/domain";
import { XeroError, type XeroApi } from "./api";
import {
  chooseAccountCode,
  chooseTaxType,
  entryLine,
  fixedPriceLine,
  type XeroAccount,
  type XeroLineItem,
  type XeroTaxRate,
} from "./invoice-lines";

// ─── What to send ───────────────────────────────────────────────────────────

export interface SendPlan {
  /** Entries not yet on a Xero invoice, oldest first. */
  entries: TimeEntry[];
  /** A fixed-price job whose price hasn't been sent yet. */
  includeFixedPrice: boolean;
}

export function planSend(
  job: Pick<Job, "id" | "billingType" | "fixedPriceCents">,
  entries: readonly TimeEntry[],
  exports: readonly Pick<XeroExport, "timeEntryId" | "jobId">[],
): SendPlan {
  const sent = new Set(exports.map((e) => e.timeEntryId));
  const fixedPriceSent = exports.some(
    (e) => e.timeEntryId === null && e.jobId === job.id,
  );
  return {
    entries: entries
      .filter((e) => !sent.has(e.id))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
          a.createdAt.localeCompare(b.createdAt),
      ),
    includeFixedPrice:
      job.billingType === "fixed" &&
      job.fixedPriceCents !== null &&
      !fixedPriceSent,
  };
}

export const isEmptyPlan = (plan: SendPlan) =>
  plan.entries.length === 0 && !plan.includeFixedPrice;

// ─── Contacts and drafts ────────────────────────────────────────────────────

interface XeroContact {
  ContactID: string;
  Name?: string;
  ContactStatus?: string;
}

const sameName = (a: string | undefined, b: string) =>
  (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/** The client's Xero contact, matched by name. */
export async function findContact(
  api: XeroApi,
  client: Pick<Client, "name">,
): Promise<XeroContact | null> {
  const { Contacts = [] } = await api.get<{ Contacts?: XeroContact[] }>(
    "/Contacts",
    { searchTerm: client.name.trim() },
  );
  return (
    Contacts.find(
      (c) => sameName(c.Name, client.name) && c.ContactStatus !== "ARCHIVED",
    ) ?? null
  );
}

async function findOrCreateContact(
  api: XeroApi,
  client: Pick<Client, "name" | "email">,
): Promise<XeroContact> {
  const existing = await findContact(api, client);
  if (existing) return existing;
  const { Contacts = [] } = await api.send<{ Contacts?: XeroContact[] }>(
    "POST",
    "/Contacts",
    {
      Contacts: [
        {
          Name: client.name.trim(),
          ...(client.email ? { EmailAddress: client.email } : {}),
        },
      ],
    },
  );
  if (!Contacts[0]) throw new XeroError("Xero didn't create the contact.");
  return Contacts[0];
}

interface XeroInvoice {
  InvoiceID: string;
  InvoiceNumber?: string;
  Type?: string;
  Status?: string;
  Contact?: { ContactID?: string };
  DateString?: string;
  Total?: number;
  CurrencyCode?: string;
  LineAmountTypes?: string;
  Reference?: string;
  LineItems?: XeroLineItem[];
}

export interface DraftSummary {
  invoiceId: string;
  invoiceNumber: string | null;
  date: ISODate | null;
  reference: string | null;
  total: number;
  currency: string | null;
}

/** The client's draft sales invoices in Xero, newest first. */
export async function listDrafts(
  api: XeroApi,
  client: Pick<Client, "name">,
): Promise<{ contactName: string | null; drafts: DraftSummary[] }> {
  const contact = await findContact(api, client);
  if (!contact) return { contactName: null, drafts: [] };
  const { Invoices = [] } = await api.get<{ Invoices?: XeroInvoice[] }>(
    "/Invoices",
    { ContactIDs: contact.ContactID, Statuses: "DRAFT" },
  );
  return {
    contactName: contact.Name ?? client.name,
    drafts: Invoices.filter((i) => i.Type === "ACCREC")
      .map((i) => ({
        invoiceId: i.InvoiceID,
        invoiceNumber: i.InvoiceNumber || null,
        date: i.DateString?.slice(0, 10) ?? null,
        reference: i.Reference || null,
        total: i.Total ?? 0,
        currency: i.CurrencyCode ?? null,
      }))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
  };
}

// ─── Sending ────────────────────────────────────────────────────────────────

/**
 * A key that's the same for the same send, so if a request is repeated
 * (e.g. a retry after a dropped connection) Xero doesn't add it twice.
 */
async function idempotencyKey(parts: readonly string[]): Promise<string> {
  const bytes = new TextEncoder().encode(parts.join("|"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type SendTarget = { invoiceId: string } | { invoiceId: null };

export interface SendResult {
  invoiceId: string;
  invoiceNumber: string | null;
}

export async function sendToXero({
  api,
  organisation,
  client,
  job,
  plan,
  target,
  today,
}: {
  api: XeroApi;
  organisation: Pick<Organisation, "gstRegistered" | "gstRateBps">;
  client: Pick<Client, "name" | "email" | "currency" | "gstApplies">;
  job: Pick<Job, "id" | "name" | "fixedPriceCents">;
  plan: SendPlan;
  target: SendTarget;
  today: ISODate;
}): Promise<SendResult> {
  if (isEmptyPlan(plan)) throw new XeroError("There's nothing new to send.");

  const [contact, { Accounts = [] }, { TaxRates = [] }] = await Promise.all([
    findOrCreateContact(api, client),
    api.get<{ Accounts?: XeroAccount[] }>("/Accounts"),
    api.get<{ TaxRates?: XeroTaxRate[] }>("/TaxRates"),
  ]);
  const coding = {
    accountCode: chooseAccountCode(Accounts),
    taxType: chooseTaxType({ organisation, client }, TaxRates),
  };
  const newLines = [
    ...(plan.includeFixedPrice ? [fixedPriceLine(job, coding)] : []),
    ...plan.entries.map((e) => entryLine(e, coding)),
  ];
  const key = await idempotencyKey([
    job.id,
    target.invoiceId ?? "new",
    String(plan.includeFixedPrice),
    ...plan.entries.map((e) => e.id),
  ]);

  if (target.invoiceId === null) {
    const { Invoices = [] } = await api.send<{ Invoices?: XeroInvoice[] }>(
      "PUT",
      "/Invoices",
      {
        Invoices: [
          {
            Type: "ACCREC",
            Contact: { ContactID: contact.ContactID },
            Date: today,
            Status: "DRAFT",
            LineAmountTypes: "Exclusive",
            CurrencyCode: client.currency,
            Reference: job.name,
            LineItems: newLines,
          },
        ],
      },
      { idempotencyKey: key },
    );
    const created = Invoices[0];
    if (!created?.InvoiceID)
      throw new XeroError("Xero didn't create the invoice.");
    return {
      invoiceId: created.InvoiceID,
      invoiceNumber: created.InvoiceNumber || null,
    };
  }

  // Adding to an existing draft. Xero replaces an invoice's lines with the
  // ones sent, so the existing lines are read first and sent back too.
  const path = `/Invoices/${encodeURIComponent(target.invoiceId)}`;
  const { Invoices: [existing] = [] } = await api.get<{
    Invoices?: XeroInvoice[];
  }>(path);
  if (!existing) throw new XeroError("That invoice couldn't be found in Xero.");
  if (existing.Status !== "DRAFT" || existing.Type !== "ACCREC") {
    throw new XeroError(
      "That invoice is no longer a draft in Xero, so it can't be added to. Choose another or send to a new draft.",
    );
  }
  if (existing.Contact?.ContactID !== contact.ContactID) {
    throw new XeroError("That draft invoice is for a different contact.");
  }
  if (existing.CurrencyCode && existing.CurrencyCode !== client.currency) {
    throw new XeroError(
      `That draft is in ${existing.CurrencyCode}, but this client is billed in ${client.currency}.`,
    );
  }
  if (existing.LineAmountTypes && existing.LineAmountTypes !== "Exclusive") {
    throw new XeroError(
      "That draft shows amounts including GST (or no GST). Change it to 'Tax exclusive' in Xero, or send to a new draft.",
    );
  }

  const { Invoices = [] } = await api.send<{ Invoices?: XeroInvoice[] }>(
    "POST",
    path,
    {
      Invoices: [
        {
          InvoiceID: existing.InvoiceID,
          LineItems: [...(existing.LineItems ?? []), ...newLines],
        },
      ],
    },
    { idempotencyKey: key },
  );
  const updated = Invoices[0] ?? existing;
  return {
    invoiceId: updated.InvoiceID,
    invoiceNumber: updated.InvoiceNumber || existing.InvoiceNumber || null,
  };
}
