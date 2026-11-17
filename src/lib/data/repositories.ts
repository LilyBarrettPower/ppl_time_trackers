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
  Member,
  Organisation,
  OrganisationId,
  TimeEntry,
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

// Read-only for now; create/update arrive with their stages (5 and 6).
export interface JobRepository {
  list(
    orgId: OrganisationId,
    options?: { clientId?: ClientId },
  ): Promise<Job[]>;
}

export interface TimeEntryRepository {
  list(
    orgId: OrganisationId,
    options?: { jobIds?: readonly JobId[] },
  ): Promise<TimeEntry[]>;
}

export interface OrganisationRepository {
  get(orgId: OrganisationId): Promise<Organisation | null>;
}

export interface MemberRepository {
  list(orgId: OrganisationId): Promise<Member[]>;
}

export interface Repositories {
  organisations: OrganisationRepository;
  members: MemberRepository;
  clients: ClientRepository;
  jobs: JobRepository;
  timeEntries: TimeEntryRepository;
}
