/**
 * Translate between database rows (snake_case, as Postgres stores them)
 * and domain objects (camelCase, as the app uses them).
 *
 * Keeping this in one place means the rest of the app never knows what
 * the columns are called, and the translation can be unit tested.
 */
import type {
  BillingType,
  Client,
  ClientId,
  Job,
  JobId,
  JobPart,
  JobPartId,
  JobStatus,
  Member,
  MemberId,
  MemberRole,
  MileageTrip,
  MileageTripId,
  OpenTrip,
  Receipt,
  ReceiptId,
  ReceiptStatus,
  Organisation,
  OrganisationId,
  RunningTimer,
  TimeEntry,
  TimeEntryId,
  XeroConnection,
  XeroExport,
} from "@/types/domain";
import type {
  ClientInput,
  JobInput,
  JobPartInput,
  MemberInput,
  MileageTripInput,
  ReceiptDetails,
  ReceiptInput,
  OrganisationSettingsInput,
  TimeEntryInput,
} from "../repositories";

// ─── Row shapes (what the database returns) ─────────────────────────────────

export interface OrganisationRow {
  id: string;
  name: string;
  currency: string;
  gst_registered: boolean;
  gst_rate_bps: number;
  /** numeric columns can arrive as strings, so we always Number() them. */
  hours_per_day: number | string;
  timezone: string;
  default_hourly_rate_cents: number | null;
  default_day_rate_cents: number | null;
  created_at: string;
}

export interface MemberRow {
  id: string;
  organisation_id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  created_at: string;
}

export interface ClientRow {
  id: string;
  organisation_id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  currency: string;
  gst_applies: boolean;
  default_hourly_rate_cents: number | null;
  default_day_rate_cents: number | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface JobRow {
  id: string;
  organisation_id: string;
  client_id: string;
  name: string;
  description: string | null;
  status: string;
  billing_type: string;
  hourly_rate_cents: number | null;
  day_rate_cents: number | null;
  fixed_price_cents: number | null;
  budget_cents: number | null;
  created_at: string;
  updated_at: string;
}

export interface TimeEntryRow {
  id: string;
  organisation_id: string;
  job_id: string;
  member_id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number;
  description: string;
  billable: boolean;
  billing_type: string;
  rate_cents: number | null;
  hours_per_day: number | string | null;
  created_at: string;
  updated_at: string;
}

export interface RunningTimerRow {
  member_id: string;
  organisation_id: string;
  job_id: string;
  description: string;
  started_at: string;
}

export interface MileageTripRow {
  id: string;
  organisation_id: string;
  member_id: string;
  job_id: string | null;
  date: string;
  start_odometer: number;
  end_odometer: number;
  purpose: string;
  created_at: string;
  updated_at: string;
}

export interface OpenTripRow {
  member_id: string;
  organisation_id: string;
  job_id: string | null;
  date: string;
  start_odometer: number;
  purpose: string;
  started_at: string;
}

export interface ReceiptRow {
  id: string;
  organisation_id: string;
  member_id: string;
  job_id: string | null;
  date: string;
  note: string;
  status: string;
  image_path: string;
  thumb_path: string;
  created_at: string;
  updated_at: string;
}

export interface XeroConnectionRow {
  organisation_id: string;
  tenant_id: string;
  tenant_name: string;
  connection_id: string;
  access_token: string;
  refresh_token: string;
  access_token_expires_at: string;
  connected_by: string;
  connected_at: string;
}

export interface XeroExportRow {
  organisation_id: string;
  job_id: string;
  time_entry_id: string | null;
  invoice_id: string;
  invoice_number: string | null;
  sent_at: string;
}

export interface JobPartRow {
  id: string;
  organisation_id: string;
  job_id: string;
  name: string;
  /** numeric, so it can arrive as a string. */
  quantity: number | string;
  cost_cents: number;
  cost_includes_gst: boolean;
  sell_cents: number;
  sell_includes_gst: boolean;
  gst_rate_bps: number;
  created_at: string;
  updated_at: string;
}

/** Postgres returns "2026-11-17T02:15:00+00:00"; the app uses "…Z" ISO strings. */
const iso = (timestamp: string) => new Date(timestamp).toISOString();

// ─── Row → domain ───────────────────────────────────────────────────────────

export const toOrganisation = (r: OrganisationRow): Organisation => ({
  id: r.id as OrganisationId,
  name: r.name,
  currency: r.currency,
  gstRegistered: r.gst_registered,
  gstRateBps: r.gst_rate_bps,
  hoursPerDay: Number(r.hours_per_day),
  timezone: r.timezone,
  defaultHourlyRateCents: r.default_hourly_rate_cents,
  defaultDayRateCents: r.default_day_rate_cents,
  createdAt: iso(r.created_at),
});

export const toMember = (r: MemberRow): Member => ({
  id: r.id as MemberId,
  organisationId: r.organisation_id as OrganisationId,
  name: r.name,
  email: r.email,
  role: r.role as MemberRole,
  active: r.active,
  createdAt: iso(r.created_at),
});

export const toClient = (r: ClientRow): Client => ({
  id: r.id as ClientId,
  organisationId: r.organisation_id as OrganisationId,
  name: r.name,
  contactName: r.contact_name,
  email: r.email,
  phone: r.phone,
  address: r.address,
  notes: r.notes,
  currency: r.currency,
  gstApplies: r.gst_applies,
  defaultHourlyRateCents: r.default_hourly_rate_cents,
  defaultDayRateCents: r.default_day_rate_cents,
  archived: r.archived,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toJob = (r: JobRow): Job => ({
  id: r.id as JobId,
  organisationId: r.organisation_id as OrganisationId,
  clientId: r.client_id as ClientId,
  name: r.name,
  description: r.description,
  status: r.status as JobStatus,
  billingType: r.billing_type as BillingType,
  hourlyRateCents: r.hourly_rate_cents,
  dayRateCents: r.day_rate_cents,
  fixedPriceCents: r.fixed_price_cents,
  budgetCents: r.budget_cents,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toTimeEntry = (r: TimeEntryRow): TimeEntry => ({
  id: r.id as TimeEntryId,
  organisationId: r.organisation_id as OrganisationId,
  jobId: r.job_id as JobId,
  memberId: r.member_id as MemberId,
  date: r.date,
  startTime: r.start_time,
  endTime: r.end_time,
  durationMinutes: r.duration_minutes,
  description: r.description,
  billable: r.billable,
  billingType: r.billing_type as BillingType,
  rateCents: r.rate_cents,
  hoursPerDay: r.hours_per_day === null ? null : Number(r.hours_per_day),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toRunningTimer = (r: RunningTimerRow): RunningTimer => ({
  organisationId: r.organisation_id as OrganisationId,
  memberId: r.member_id as MemberId,
  jobId: r.job_id as JobId,
  description: r.description,
  startedAt: iso(r.started_at),
});

export const toMileageTrip = (r: MileageTripRow): MileageTrip => ({
  id: r.id as MileageTripId,
  organisationId: r.organisation_id as OrganisationId,
  memberId: r.member_id as MemberId,
  jobId: r.job_id as JobId | null,
  date: r.date,
  startOdometer: r.start_odometer,
  endOdometer: r.end_odometer,
  purpose: r.purpose,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toOpenTrip = (r: OpenTripRow): OpenTrip => ({
  organisationId: r.organisation_id as OrganisationId,
  memberId: r.member_id as MemberId,
  jobId: r.job_id as JobId | null,
  date: r.date,
  startOdometer: r.start_odometer,
  purpose: r.purpose,
  startedAt: iso(r.started_at),
});

export const toReceipt = (r: ReceiptRow): Receipt => ({
  id: r.id as ReceiptId,
  organisationId: r.organisation_id as OrganisationId,
  memberId: r.member_id as MemberId,
  jobId: r.job_id as JobId | null,
  date: r.date,
  note: r.note,
  status: r.status as ReceiptStatus,
  imagePath: r.image_path,
  thumbPath: r.thumb_path,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const toXeroConnection = (r: XeroConnectionRow): XeroConnection => ({
  organisationId: r.organisation_id as OrganisationId,
  tenantId: r.tenant_id,
  tenantName: r.tenant_name,
  connectionId: r.connection_id,
  accessToken: r.access_token,
  refreshToken: r.refresh_token,
  accessTokenExpiresAt: iso(r.access_token_expires_at),
  connectedBy: r.connected_by as MemberId,
  connectedAt: iso(r.connected_at),
});

export const toXeroExport = (r: XeroExportRow): XeroExport => ({
  organisationId: r.organisation_id as OrganisationId,
  jobId: r.job_id as JobId,
  timeEntryId: r.time_entry_id as TimeEntryId | null,
  invoiceId: r.invoice_id,
  invoiceNumber: r.invoice_number,
  sentAt: iso(r.sent_at),
});

export const toJobPart = (r: JobPartRow): JobPart => ({
  id: r.id as JobPartId,
  organisationId: r.organisation_id as OrganisationId,
  jobId: r.job_id as JobId,
  name: r.name,
  quantity: Number(r.quantity),
  costCents: r.cost_cents,
  costIncludesGst: r.cost_includes_gst,
  sellCents: r.sell_cents,
  sellIncludesGst: r.sell_includes_gst,
  gstRateBps: r.gst_rate_bps,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

// ─── Domain input → row ─────────────────────────────────────────────────────
// Only the columns a person may set. IDs, organisation and timestamps are
// added by the repository or the database.

export const fromOrganisationInput = (i: OrganisationSettingsInput) => ({
  name: i.name,
  currency: i.currency,
  gst_registered: i.gstRegistered,
  gst_rate_bps: i.gstRateBps,
  hours_per_day: i.hoursPerDay,
  timezone: i.timezone,
  default_hourly_rate_cents: i.defaultHourlyRateCents,
  default_day_rate_cents: i.defaultDayRateCents,
});

export const fromMemberInput = (i: MemberInput) => ({
  name: i.name,
  email: i.email,
  role: i.role,
});

export const fromClientInput = (i: ClientInput) => ({
  name: i.name,
  contact_name: i.contactName,
  email: i.email,
  phone: i.phone,
  address: i.address,
  notes: i.notes,
  currency: i.currency,
  gst_applies: i.gstApplies,
  default_hourly_rate_cents: i.defaultHourlyRateCents,
  default_day_rate_cents: i.defaultDayRateCents,
});

export const fromJobInput = (i: JobInput) => ({
  client_id: i.clientId,
  name: i.name,
  description: i.description,
  status: i.status,
  billing_type: i.billingType,
  hourly_rate_cents: i.hourlyRateCents,
  day_rate_cents: i.dayRateCents,
  fixed_price_cents: i.fixedPriceCents,
  budget_cents: i.budgetCents,
});

export const fromTimeEntryInput = (i: TimeEntryInput) => ({
  job_id: i.jobId,
  member_id: i.memberId,
  date: i.date,
  start_time: i.startTime,
  end_time: i.endTime,
  duration_minutes: i.durationMinutes,
  description: i.description,
  billable: i.billable,
  billing_type: i.billingType,
  rate_cents: i.rateCents,
  hours_per_day: i.hoursPerDay,
});

export const fromMileageTripInput = (i: MileageTripInput) => ({
  member_id: i.memberId,
  job_id: i.jobId,
  date: i.date,
  start_odometer: i.startOdometer,
  end_odometer: i.endOdometer,
  purpose: i.purpose,
});

export const fromReceiptDetails = (d: ReceiptDetails) => ({
  date: d.date,
  job_id: d.jobId,
  note: d.note,
});

export const fromReceiptInput = (i: ReceiptInput) => ({
  ...fromReceiptDetails(i),
  member_id: i.memberId,
  status: i.status,
  image_path: i.imagePath,
  thumb_path: i.thumbPath,
});

export const fromXeroConnection = (c: XeroConnection) => ({
  organisation_id: c.organisationId,
  tenant_id: c.tenantId,
  tenant_name: c.tenantName,
  connection_id: c.connectionId,
  access_token: c.accessToken,
  refresh_token: c.refreshToken,
  access_token_expires_at: c.accessTokenExpiresAt,
  connected_by: c.connectedBy,
  connected_at: c.connectedAt,
});

export const fromJobPartInput = (i: JobPartInput) => ({
  name: i.name,
  quantity: i.quantity,
  cost_cents: i.costCents,
  cost_includes_gst: i.costIncludesGst,
  sell_cents: i.sellCents,
  sell_includes_gst: i.sellIncludesGst,
  gst_rate_bps: i.gstRateBps,
});
