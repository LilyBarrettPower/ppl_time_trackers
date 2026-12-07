/**
 * Repository interfaces: the contract between the app and its data source.
 *
 * Pages and Server Actions only ever talk to these interfaces. Today they
 * are implemented over in-memory sample data; in Stage 9 a Supabase
 * implementation will satisfy the same contract and the app won't notice.
 *
 * Every method takes an organisationId. Scoping every query to one
 * organisation is what keeps one business's data invisible to another
 * (Supabase row-level security will enforce it again at the database).
 */
import type {
  Client,
  ClientId,
  Job,
  JobId,
  JobPart,
  JobPartId,
  ISODate,
  JobStatus,
  Member,
  MileageTrip,
  MileageTripId,
  OpenTrip,
  Receipt,
  ReceiptId,
  ReceiptStatus,
  MemberId,
  Organisation,
  OrganisationId,
  RunningTimer,
  TimeEntry,
  TimeEntryId,
  XeroConnection,
  XeroExport,
} from "@/types/domain";

/** The fields a person can set on a client. The rest are managed by the system. */
export type ClientInput = Pick<
  Client,
  | "name"
  | "contactName"
  | "email"
  | "phone"
  | "address"
  | "notes"
  | "currency"
  | "gstApplies"
  | "defaultHourlyRateCents"
  | "defaultDayRateCents"
>;

export type ClientStatusFilter = "active" | "archived" | "all";

export interface ClientRepository {
  /** Sorted by name. Defaults to active (non-archived) clients. */
  list(
    orgId: OrganisationId,
    options?: { status?: ClientStatusFilter },
  ): Promise<Client[]>;
  get(orgId: OrganisationId, id: ClientId): Promise<Client | null>;
  create(orgId: OrganisationId, input: ClientInput): Promise<Client>;
  /** Returns null if the client doesn't exist in this organisation. */
  update(
    orgId: OrganisationId,
    id: ClientId,
    input: ClientInput,
  ): Promise<Client | null>;
  setArchived(
    orgId: OrganisationId,
    id: ClientId,
    archived: boolean,
  ): Promise<Client | null>;
}

/** The fields a person can set on a job. */
export type JobInput = Pick<
  Job,
  | "clientId"
  | "name"
  | "description"
  | "status"
  | "billingType"
  | "hourlyRateCents"
  | "dayRateCents"
  | "fixedPriceCents"
  | "budgetCents"
>;

export interface JobRepository {
  /** Sorted by name. Optionally filtered by client and/or status. */
  list(
    orgId: OrganisationId,
    options?: { clientId?: ClientId; status?: JobStatus },
  ): Promise<Job[]>;
  get(orgId: OrganisationId, id: JobId): Promise<Job | null>;
  create(orgId: OrganisationId, input: JobInput): Promise<Job>;
  /** Returns null if the job doesn't exist in this organisation. */
  update(
    orgId: OrganisationId,
    id: JobId,
    input: JobInput,
  ): Promise<Job | null>;
}

/**
 * Everything stored on a time entry except system fields. Includes the
 * billing snapshot, which the caller works out with buildEntrySnapshot.
 */
export type TimeEntryInput = Omit<
  TimeEntry,
  "id" | "organisationId" | "createdAt" | "updatedAt"
>;

export interface TimeEntryFilter {
  jobIds?: readonly JobId[];
  memberId?: MemberId;
  /** Inclusive date range, "YYYY-MM-DD". */
  from?: ISODate;
  to?: ISODate;
}

export interface TimeEntryRepository {
  /** Newest first. */
  list(orgId: OrganisationId, filter?: TimeEntryFilter): Promise<TimeEntry[]>;
  get(orgId: OrganisationId, id: TimeEntryId): Promise<TimeEntry | null>;
  create(orgId: OrganisationId, input: TimeEntryInput): Promise<TimeEntry>;
  update(
    orgId: OrganisationId,
    id: TimeEntryId,
    input: TimeEntryInput,
  ): Promise<TimeEntry | null>;
  /** Returns false if there was nothing to delete. */
  delete(orgId: OrganisationId, id: TimeEntryId): Promise<boolean>;
}

export interface TimerRepository {
  get(orgId: OrganisationId, memberId: MemberId): Promise<RunningTimer | null>;
  /** Starts a timer, replacing any the member already has. */
  start(
    orgId: OrganisationId,
    timer: Omit<RunningTimer, "organisationId">,
  ): Promise<RunningTimer>;
  clear(orgId: OrganisationId, memberId: MemberId): Promise<void>;
}

/** Everything stored on a trip except system fields. */
export type MileageTripInput = Omit<
  MileageTrip,
  "id" | "organisationId" | "createdAt" | "updatedAt"
>;

export interface MileageTripFilter {
  memberId?: MemberId;
  jobId?: JobId;
  /** Inclusive date range, "YYYY-MM-DD". */
  from?: ISODate;
  to?: ISODate;
}

export interface MileageRepository {
  /** Newest first. */
  listTrips(
    orgId: OrganisationId,
    filter?: MileageTripFilter,
  ): Promise<MileageTrip[]>;
  getTrip(
    orgId: OrganisationId,
    id: MileageTripId,
  ): Promise<MileageTrip | null>;
  /** The member's trip with the highest odometer reading, if any. */
  latestTrip(
    orgId: OrganisationId,
    memberId: MemberId,
  ): Promise<MileageTrip | null>;
  createTrip(
    orgId: OrganisationId,
    input: MileageTripInput,
  ): Promise<MileageTrip>;
  updateTrip(
    orgId: OrganisationId,
    id: MileageTripId,
    input: MileageTripInput,
  ): Promise<MileageTrip | null>;
  /** Returns false if there was nothing to delete. */
  deleteTrip(orgId: OrganisationId, id: MileageTripId): Promise<boolean>;

  /** The member's started-but-unfinished trip, if any. */
  getOpenTrip(
    orgId: OrganisationId,
    memberId: MemberId,
  ): Promise<OpenTrip | null>;
  /** Starts a trip, replacing any open one the member already has. */
  startOpenTrip(
    orgId: OrganisationId,
    trip: Omit<OpenTrip, "organisationId">,
  ): Promise<OpenTrip>;
  clearOpenTrip(orgId: OrganisationId, memberId: MemberId): Promise<void>;
}

/** Everything stored on a receipt except system fields. */
export type ReceiptInput = Omit<
  Receipt,
  "id" | "organisationId" | "createdAt" | "updatedAt"
>;

/** The details a person can change after adding a receipt. */
export type ReceiptDetails = Pick<Receipt, "date" | "jobId" | "note">;

export interface ReceiptRepository {
  /** Newest first. */
  list(
    orgId: OrganisationId,
    filter?: { status?: ReceiptStatus },
  ): Promise<Receipt[]>;
  get(orgId: OrganisationId, id: ReceiptId): Promise<Receipt | null>;
  /** The ID is chosen first, because the photos' file names use it. */
  create(
    orgId: OrganisationId,
    id: ReceiptId,
    input: ReceiptInput,
  ): Promise<Receipt>;
  update(
    orgId: OrganisationId,
    id: ReceiptId,
    details: ReceiptDetails,
  ): Promise<Receipt | null>;
  setStatus(
    orgId: OrganisationId,
    id: ReceiptId,
    status: ReceiptStatus,
  ): Promise<Receipt | null>;
  /** Returns the deleted receipt (so its photos can be removed), or null. */
  delete(orgId: OrganisationId, id: ReceiptId): Promise<Receipt | null>;
}

/**
 * Where receipt photos are kept. Paths are "<organisation id>/<file>", and
 * the storage refuses paths outside the caller's organisation.
 */
export interface ReceiptFileStore {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(paths: readonly string[]): Promise<void>;
  /** Links the browser can show, valid for a while. Path → URL. */
  urls(paths: readonly string[]): Promise<Map<string, string>>;
}

/**
 * The Xero connection, with its access keys. Only server code reads it,
 * and only after checking the caller may use Xero.
 */
export interface XeroConnectionStore {
  get(orgId: OrganisationId): Promise<XeroConnection | null>;
  /** Creates or replaces the organisation's connection. */
  save(connection: XeroConnection): Promise<void>;
  remove(orgId: OrganisationId): Promise<void>;
}

export interface XeroExportRepository {
  listForJob(orgId: OrganisationId, jobId: JobId): Promise<XeroExport[]>;
  record(
    orgId: OrganisationId,
    exports: readonly Omit<XeroExport, "organisationId">[],
  ): Promise<void>;
}

/** Everything stored on a part except system fields. */
export type JobPartInput = Omit<
  JobPart,
  "id" | "organisationId" | "jobId" | "createdAt" | "updatedAt"
>;

export interface JobPartRepository {
  /** Oldest first (the order they were added). */
  list(orgId: OrganisationId, jobId: JobId): Promise<JobPart[]>;
  get(orgId: OrganisationId, id: JobPartId): Promise<JobPart | null>;
  create(
    orgId: OrganisationId,
    jobId: JobId,
    input: JobPartInput,
  ): Promise<JobPart>;
  update(
    orgId: OrganisationId,
    id: JobPartId,
    input: JobPartInput,
  ): Promise<JobPart | null>;
  /** Returns false if there was nothing to delete. */
  delete(orgId: OrganisationId, id: JobPartId): Promise<boolean>;
}

/** The business settings a person can change. */
export type OrganisationSettingsInput = Pick<
  Organisation,
  | "name"
  | "currency"
  | "gstRegistered"
  | "gstRateBps"
  | "hoursPerDay"
  | "timezone"
  | "defaultHourlyRateCents"
  | "defaultDayRateCents"
>;

export interface OrganisationRepository {
  get(orgId: OrganisationId): Promise<Organisation | null>;
  update(
    orgId: OrganisationId,
    input: OrganisationSettingsInput,
  ): Promise<Organisation | null>;
}

/** The fields a person can set on a member. */
export type MemberInput = Pick<Member, "name" | "email" | "role">;

export interface MemberRepository {
  /** Includes inactive members (their time is still in reports). Sorted by name. */
  list(orgId: OrganisationId): Promise<Member[]>;
  get(orgId: OrganisationId, id: MemberId): Promise<Member | null>;
  /** `userId` links the member to their login (Supabase mode). */
  create(
    orgId: OrganisationId,
    input: MemberInput,
    options?: { userId?: string },
  ): Promise<Member>;
  update(
    orgId: OrganisationId,
    id: MemberId,
    input: MemberInput,
  ): Promise<Member | null>;
  /**
   * Deactivate or reactivate. We never delete members: their name must
   * stay on the time they logged.
   */
  setActive(
    orgId: OrganisationId,
    id: MemberId,
    active: boolean,
  ): Promise<Member | null>;
}

export interface Repositories {
  organisations: OrganisationRepository;
  members: MemberRepository;
  clients: ClientRepository;
  jobs: JobRepository;
  jobParts: JobPartRepository;
  timeEntries: TimeEntryRepository;
  timers: TimerRepository;
  mileage: MileageRepository;
  receipts: ReceiptRepository;
  receiptFiles: ReceiptFileStore;
  xeroConnections: XeroConnectionStore;
  xeroExports: XeroExportRepository;
}
