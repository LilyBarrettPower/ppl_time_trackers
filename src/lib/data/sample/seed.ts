/**
 * Sample data used until Supabase is connected.
 *
 * Designed to exercise every billing rule:
 *  - all three billing types (hourly, day, fixed)
 *  - every level of rate fallback (entry override, job, client, organisation)
 *  - a zero-rated (no GST) overseas client
 *  - billable and non-billable entries, from two different members
 */
import { buildEntrySnapshot } from "@/lib/domain/billing";
import type {
  Cents,
  Client,
  ClientId,
  ISODate,
  Job,
  JobId,
  JobPart,
  JobPartId,
  Member,
  MemberId,
  MileageTrip,
  MileageTripId,
  OpenTrip,
  Receipt,
  Organisation,
  OrganisationId,
  RunningTimer,
  TimeEntry,
  TimeEntryId,
  TimeOfDay,
  XeroConnection,
  XeroExport,
} from "@/types/domain";

export interface SampleDataset {
  organisation: Organisation;
  members: Member[];
  clients: Client[];
  jobs: Job[];
  jobParts: JobPart[];
  timeEntries: TimeEntry[];
  /** Running timers (none to begin with). */
  timers: RunningTimer[];
  mileageTrips: MileageTrip[];
  /** Started-but-unfinished trips (none to begin with). */
  openTrips: OpenTrip[];
  receipts: Receipt[];
  /** Receipt photos, by path (none to begin with). */
  receiptFiles: Record<string, { bytes: Uint8Array; contentType: string }>;
  xeroConnections: XeroConnection[];
  xeroExports: XeroExport[];
}

const CREATED = "2026-11-01T00:00:00.000Z";
const ORG_ID = "org_demo" as OrganisationId;

// ─── Organisation & members ─────────────────────────────────────────────────

const organisation: Organisation = {
  id: ORG_ID,
  name: "Demo Contracting Ltd",
  currency: "NZD",
  gstRegistered: true,
  gstRateBps: 1500,
  hoursPerDay: 8,
  timezone: "Pacific/Auckland",
  defaultHourlyRateCents: 9500, // $95/hr
  defaultDayRateCents: 70000, // $700/day
  createdAt: CREATED,
};

const members: Member[] = [
  {
    id: "mem_alex" as MemberId,
    organisationId: ORG_ID,
    name: "Alex Morgan",
    email: "alex@example.com",
    role: "owner",
    active: true,
    createdAt: CREATED,
  },
  {
    id: "mem_sam" as MemberId,
    organisationId: ORG_ID,
    name: "Sam Taylor",
    email: "sam@example.com",
    role: "member",
    active: true,
    createdAt: CREATED,
  },
];

// ─── Clients ────────────────────────────────────────────────────────────────

function client(fields: Pick<Client, "id" | "name"> & Partial<Client>): Client {
  return {
    organisationId: ORG_ID,
    contactName: null,
    email: null,
    phone: null,
    address: null,
    notes: null,
    currency: "NZD",
    gstApplies: true,
    defaultHourlyRateCents: null,
    defaultDayRateCents: null,
    archived: false,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...fields,
  };
}

const clients: Client[] = [
  client({
    id: "cli_harbour" as ClientId,
    name: "Harbour Software Ltd",
    contactName: "Priya Shah",
    email: "accounts@harbour.example.com",
    phone: "09 555 0101",
    address: "12 Quay Street, Auckland 1010",
    defaultHourlyRateCents: 14000, // $140/hr
  }),
  client({
    id: "cli_southern" as ClientId,
    name: "Southern Building Co",
    contactName: "Mere Walker",
    email: "mere@southern.example.com",
    defaultDayRateCents: 85000, // $850/day
  }),
  client({
    id: "cli_pacific" as ClientId,
    name: "Pacific Ventures Inc",
    contactName: "Jordan Lee",
    notes: "Overseas client (USA): services are zero-rated for GST.",
    gstApplies: false,
    defaultHourlyRateCents: 15000, // $150/hr
  }),
  client({
    id: "cli_greenleaf" as ClientId,
    name: "Greenleaf Cafe",
    contactName: "Tom Ngata",
    // No rates set: falls back to the organisation defaults.
  }),
];

// ─── Jobs ───────────────────────────────────────────────────────────────────

function job(
  fields: Pick<Job, "id" | "clientId" | "name" | "billingType"> & Partial<Job>,
): Job {
  return {
    organisationId: ORG_ID,
    description: null,
    status: "active",
    hourlyRateCents: null,
    dayRateCents: null,
    fixedPriceCents: null,
    budgetCents: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...fields,
  };
}

const jobs: Job[] = [
  job({
    id: "job_portal" as JobId,
    clientId: "cli_harbour" as ClientId,
    name: "Customer portal rebuild",
    description: "Rebuild the customer self-service portal in Next.js.",
    billingType: "hourly",
    hourlyRateCents: 16000, // $160/hr job rate overrides the client's $140
    budgetCents: 2_000_000, // $20,000
  }),
  job({
    id: "job_support" as JobId,
    clientId: "cli_harbour" as ClientId,
    name: "Monthly support",
    billingType: "hourly",
    // No job rate: uses the client's $140/hr
  }),
  job({
    id: "job_fitout" as JobId,
    clientId: "cli_southern" as ClientId,
    name: "Office fit-out project management",
    billingType: "day",
    // No job rate: uses the client's $850/day
  }),
  job({
    id: "job_api" as JobId,
    clientId: "cli_pacific" as ClientId,
    name: "Payments API integration",
    billingType: "fixed",
    fixedPriceCents: 1_200_000, // $12,000
  }),
  job({
    id: "job_website" as JobId,
    clientId: "cli_greenleaf" as ClientId,
    name: "Website refresh",
    billingType: "hourly",
    status: "completed",
    // No job or client rate: uses the organisation's $95/hr
  }),
];

// ─── Time entries ───────────────────────────────────────────────────────────

interface EntryInput {
  id: string;
  jobId: string;
  memberId: string;
  date: ISODate;
  minutes: number;
  description: string;
  billable?: boolean;
  start?: TimeOfDay;
  end?: TimeOfDay;
  overrideCents?: Cents;
}

/**
 * Builds an entry the same way the app will: looking up the job and client
 * and snapshotting the rate with buildEntrySnapshot.
 */
function entry(input: EntryInput): TimeEntry {
  const j = jobs.find((x) => x.id === input.jobId);
  const c = clients.find((x) => x.id === j?.clientId);
  if (!j || !c) throw new Error(`Seed: bad job reference ${input.jobId}`);

  return {
    id: input.id as TimeEntryId,
    organisationId: ORG_ID,
    jobId: j.id,
    memberId: input.memberId as MemberId,
    date: input.date,
    startTime: input.start ?? null,
    endTime: input.end ?? null,
    durationMinutes: input.minutes,
    description: input.description,
    billable: input.billable ?? true,
    ...buildEntrySnapshot({
      job: j,
      client: c,
      organisation,
      overrideCents: input.overrideCents ?? null,
    }),
    createdAt: `${input.date}T09:00:00.000Z`,
    updatedAt: `${input.date}T09:00:00.000Z`,
  };
}

// One entry per line reads like a table, so we ask Prettier not to reflow it.
// prettier-ignore
const timeEntries: TimeEntry[] = [
  // Customer portal (hourly, $160 job rate)
  entry({ id: "te_01", jobId: "job_portal", memberId: "mem_alex", date: "2026-11-02", minutes: 240, start: "09:00", end: "13:00", description: "Kick-off and technical design" }),
  entry({ id: "te_02", jobId: "job_portal", memberId: "mem_sam", date: "2026-11-03", minutes: 450, description: "Authentication and account pages" }),
  entry({ id: "te_03", jobId: "job_portal", memberId: "mem_alex", date: "2026-11-05", minutes: 90, description: "Internal code review", billable: false }),
  entry({ id: "te_04", jobId: "job_portal", memberId: "mem_sam", date: "2026-11-10", minutes: 375, description: "Billing history screens" }),

  // Monthly support (hourly, client's $140; one entry with a manual rate)
  entry({ id: "te_05", jobId: "job_support", memberId: "mem_alex", date: "2026-11-04", minutes: 45, description: "Investigate login error" }),
  entry({ id: "te_06", jobId: "job_support", memberId: "mem_alex", date: "2026-11-12", minutes: 120, start: "19:00", end: "21:00", description: "After-hours server fix", overrideCents: 21000 }),

  // Office fit-out (day rate, client's $850/day, 8h days)
  entry({ id: "te_07", jobId: "job_fitout", memberId: "mem_sam", date: "2026-11-02", minutes: 480, description: "Site visit and planning" }),
  entry({ id: "te_08", jobId: "job_fitout", memberId: "mem_sam", date: "2026-11-09", minutes: 240, description: "Contractor coordination" }),
  entry({ id: "te_09", jobId: "job_fitout", memberId: "mem_alex", date: "2026-11-11", minutes: 360, description: "Supplier meetings" }),

  // Payments API (fixed $12,000, time still tracked)
  entry({ id: "te_10", jobId: "job_api", memberId: "mem_alex", date: "2026-11-06", minutes: 420, description: "API design and sandbox setup" }),
  entry({ id: "te_11", jobId: "job_api", memberId: "mem_sam", date: "2026-11-13", minutes: 480, description: "Webhook handling" }),
  entry({ id: "te_12", jobId: "job_api", memberId: "mem_alex", date: "2026-11-16", minutes: 300, description: "Testing and handover docs" }),

  // Website refresh (hourly, organisation's $95; completed)
  entry({ id: "te_13", jobId: "job_website", memberId: "mem_sam", date: "2026-11-03", minutes: 180, description: "New menu page and photos" }),
];

// ─── Mileage ────────────────────────────────────────────────────────────────

function trip(
  id: string,
  date: ISODate,
  start: number,
  end: number,
  jobId: string | null,
  purpose: string,
): MileageTrip {
  return {
    id: id as MileageTripId,
    organisationId: ORG_ID,
    memberId: "mem_alex" as MemberId,
    jobId: jobId as JobId | null,
    date,
    startOdometer: start,
    endOdometer: end,
    purpose,
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`,
  };
}

// prettier-ignore
const mileageTrips: MileageTrip[] = [
  trip("trip_01", "2026-11-02", 52_410, 52_448, "job_portal", "Kick-off meeting at Harbour Software"),
  trip("trip_02", "2026-11-05", 52_590, 52_603, null, "Bank and post office"),
  trip("trip_03", "2026-11-11", 52_871, 52_957, "job_fitout", "Supplier meetings"),
];

// ─── Job parts ──────────────────────────────────────────────────────────────

function part(
  id: string,
  jobId: string,
  name: string,
  quantity: number,
  cost: { cents: Cents; incl: boolean },
  sell: { cents: Cents; incl: boolean },
): JobPart {
  return {
    id: id as JobPartId,
    organisationId: ORG_ID,
    jobId: jobId as JobId,
    name,
    quantity,
    costCents: cost.cents,
    costIncludesGst: cost.incl,
    sellCents: sell.cents,
    sellIncludesGst: sell.incl,
    gstRateBps: 1500,
    createdAt: CREATED,
    updatedAt: CREATED,
  };
}

// prettier-ignore
const jobParts: JobPart[] = [
  part("part_01", "job_fitout", "Office chairs", 6, { cents: 28750, incl: true }, { cents: 32000, incl: false }),
  part("part_02", "job_fitout", "Cable trays (per metre)", 12.5, { cents: 1840, incl: false }, { cents: 2600, incl: false }),
];

const dataset: SampleDataset = {
  organisation,
  members,
  clients,
  jobs,
  jobParts,
  timeEntries,
  timers: [],
  mileageTrips,
  openTrips: [],
  receipts: [],
  receiptFiles: {},
  xeroConnections: [],
  xeroExports: [],
};

/**
 * Returns a fresh deep copy of the sample data. The in-memory store (Stage 4)
 * will modify its copy, so this keeps the original pristine — e.g. for tests.
 */
export function createSampleData(): SampleDataset {
  return structuredClone(dataset);
}
