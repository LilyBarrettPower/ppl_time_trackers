/**
 * Core domain types for the time tracker.
 *
 * These describe what the app *stores*. They mirror the future Supabase
 * tables, which is why optional values use `T | null` (like a database NULL)
 * rather than `?` (missing property).
 */

// ─── Units ──────────────────────────────────────────────────────────────────
// These aliases are all `number` or `string` underneath. They exist to make
// the meaning of a value obvious when reading code.

/** Money as a whole number of cents. 8500 = $85.00. Never a decimal. */
export type Cents = number;

/** A duration as a whole number of minutes. */
export type Minutes = number;

/** A percentage in basis points (hundredths of a percent). 1500 = 15%. */
export type BasisPoints = number;

/** ISO 4217 currency code, e.g. "NZD". */
export type CurrencyCode = string;

/** A calendar date with no time or timezone: "YYYY-MM-DD". */
export type ISODate = string;

/** A time of day, 24-hour: "HH:MM". */
export type TimeOfDay = string;

/** A full timestamp in ISO 8601 format (UTC), e.g. "2026-11-17T02:15:00Z". */
export type ISODateTime = string;

// ─── IDs ────────────────────────────────────────────────────────────────────
// "Branded" types: each ID is a string with an invisible tag attached, so
// TypeScript won't let you pass a ClientId where a JobId is expected.
// The tag only exists at compile time and has zero runtime cost.

type Brand<T, Name extends string> = T & { readonly __brand: Name };

export type OrganisationId = Brand<string, "OrganisationId">;
export type MemberId = Brand<string, "MemberId">;
export type ClientId = Brand<string, "ClientId">;
export type JobId = Brand<string, "JobId">;
export type TimeEntryId = Brand<string, "TimeEntryId">;

// ─── Enumerations ───────────────────────────────────────────────────────────
// Defined as `const` arrays so the same list can drive TypeScript types,
// Zod validation and dropdown options in the UI, all from one source.

export const BILLING_TYPES = ["hourly", "day", "fixed"] as const;
export type BillingType = (typeof BILLING_TYPES)[number];

export const JOB_STATUSES = ["active", "on_hold", "completed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const MEMBER_ROLES = ["owner", "admin", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

// ─── Entities ───────────────────────────────────────────────────────────────

/** The contracting business. Everything else belongs to one organisation. */
export interface Organisation {
  id: OrganisationId;
  name: string;
  /** Default currency for new clients. */
  currency: CurrencyCode;
  /** Unregistered businesses (under the GST threshold) charge no GST. */
  gstRegistered: boolean;
  gstRateBps: BasisPoints;
  /** Used to convert logged hours into days for day-rate jobs. */
  hoursPerDay: number;
  /**
   * IANA time zone, e.g. "Pacific/Auckland". Decides what "today" means
   * and the local times recorded by timers (servers often run in UTC).
   */
  timezone: string;
  defaultHourlyRateCents: Cents | null;
  defaultDayRateCents: Cents | null;
  createdAt: ISODateTime;
}

/** A person who can log in and record time. */
export interface Member {
  id: MemberId;
  organisationId: OrganisationId;
  name: string;
  email: string;
  role: MemberRole;
  /** Inactive members keep their history but can't log in. */
  active: boolean;
  createdAt: ISODateTime;
}

export interface Client {
  id: ClientId;
  organisationId: OrganisationId;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  currency: CurrencyCode;
  /** False for zero-rated clients, e.g. overseas customers. */
  gstApplies: boolean;
  defaultHourlyRateCents: Cents | null;
  defaultDayRateCents: Cents | null;
  /** Archived clients are hidden from pickers but keep their history. */
  archived: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Job {
  id: JobId;
  organisationId: OrganisationId;
  clientId: ClientId;
  name: string;
  description: string | null;
  status: JobStatus;
  billingType: BillingType;
  /** Hourly jobs: overrides the client/organisation default when set. */
  hourlyRateCents: Cents | null;
  /** Day-rate jobs: overrides the client/organisation default when set. */
  dayRateCents: Cents | null;
  /** Fixed-price jobs: the agreed price (required for fixed jobs). */
  fixedPriceCents: Cents | null;
  /** Optional budget cap (excl. GST) to track progress against. */
  budgetCents: Cents | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/**
 * One block of work by one member on one job.
 *
 * The "snapshot" fields record how the entry was billed *at the moment it
 * was saved*, so changing a rate later never rewrites past amounts.
 */
export interface TimeEntry {
  id: TimeEntryId;
  organisationId: OrganisationId;
  jobId: JobId;
  memberId: MemberId;
  date: ISODate;
  /** Optional: set when the time was logged with start/end times or a timer. */
  startTime: TimeOfDay | null;
  endTime: TimeOfDay | null;
  durationMinutes: Minutes;
  description: string;
  billable: boolean;

  // Snapshot
  billingType: BillingType;
  /** Hourly rate (hourly jobs) or day rate (day jobs). Null for fixed jobs. */
  rateCents: Cents | null;
  /** Hours in a day when saved. Day-rate entries only, otherwise null. */
  hoursPerDay: number | null;

  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/**
 * A timer someone has started but not yet stopped. At most one per member.
 *
 * Only the start moment is stored; the browser works out the elapsed time.
 * Keeping it on the server means it survives closing the browser and can
 * be stopped from a different device.
 */
export interface RunningTimer {
  organisationId: OrganisationId;
  memberId: MemberId;
  jobId: JobId;
  description: string;
  startedAt: ISODateTime;
}

/** Whole kilometres, e.g. an odometer reading or a trip's distance. */
export type Kilometres = number;

export type MileageTripId = Brand<string, "MileageTripId">;

/**
 * One business trip in a member's work vehicle, logged from the odometer.
 * The distance is worked out from the readings, never stored separately.
 */
export interface MileageTrip {
  id: MileageTripId;
  organisationId: OrganisationId;
  memberId: MemberId;
  /** Optional: driving can be for the business without being for a client. */
  jobId: JobId | null;
  date: ISODate;
  startOdometer: Kilometres;
  endOdometer: Kilometres;
  /** What the trip was for (Inland Revenue expects this in a logbook). */
  purpose: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/**
 * A trip that's been started but not finished: the start reading is in,
 * the end reading comes when you arrive. At most one per member. Kept on
 * the server, like a running timer, so it survives closing the app.
 */
export interface OpenTrip {
  organisationId: OrganisationId;
  memberId: MemberId;
  jobId: JobId | null;
  /** The day the trip started (business time zone): the trip's date. */
  date: ISODate;
  startOdometer: Kilometres;
  purpose: string;
  startedAt: ISODateTime;
}

export type ReceiptId = Brand<string, "ReceiptId">;

export const RECEIPT_STATUSES = ["to_process", "processed"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/**
 * A photo of a receipt, kept until it's been dealt with (e.g. entered into
 * the accounts). The photos live in file storage; this records where.
 */
export interface Receipt {
  id: ReceiptId;
  organisationId: OrganisationId;
  /** Who added it. */
  memberId: MemberId;
  jobId: JobId | null;
  /** The date on the receipt (defaults to the day it was added). */
  date: ISODate;
  note: string;
  status: ReceiptStatus;
  /** The photo, shrunk to at most 2000px, as JPEG. */
  imagePath: string;
  /** A small copy for lists. */
  thumbPath: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/**
 * The business's link to its Xero organisation. Holds the Xero access
 * keys, so it's only ever read on the server (never sent to a browser).
 */
export interface XeroConnection {
  organisationId: OrganisationId;
  /** Xero's ID for the connected organisation ("tenant"). */
  tenantId: string;
  tenantName: string;
  /** Xero's ID for this connection, used to disconnect. */
  connectionId: string;
  accessToken: string;
  /** Xero refresh tokens are single-use: each refresh returns a new one. */
  refreshToken: string;
  accessTokenExpiresAt: ISODateTime;
  connectedBy: MemberId;
  connectedAt: ISODateTime;
}

/**
 * A record that something from a job went onto a Xero invoice: a time
 * entry, or (with no entry) a fixed-price job's price. So nothing is sent
 * twice.
 */
export interface XeroExport {
  organisationId: OrganisationId;
  jobId: JobId;
  /** Null for a fixed-price job's price line. */
  timeEntryId: TimeEntryId | null;
  invoiceId: string;
  invoiceNumber: string | null;
  sentAt: ISODateTime;
}

export type JobPartId = Brand<string, "JobPartId">;

/**
 * A part (or material) used on a job, with what it cost and what it's
 * sold for. Prices are kept as typed, incl. or excl. GST, with the GST
 * rate at the time, so they never change if the rate does.
 */
export interface JobPart {
  id: JobPartId;
  organisationId: OrganisationId;
  jobId: JobId;
  name: string;
  /** Can be fractional, e.g. 2.5 metres. */
  quantity: number;
  /** Per unit, as typed. 0 if not filled in. */
  costCents: Cents;
  costIncludesGst: boolean;
  /** Per unit, as typed. 0 if not filled in. */
  sellCents: Cents;
  sellIncludesGst: boolean;
  /** The GST rate when the prices were entered (for taking GST out). */
  gstRateBps: BasisPoints;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}
