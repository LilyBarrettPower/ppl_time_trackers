/**
 * In-memory implementation of the repositories, over the sample dataset.
 *
 * It deliberately behaves like a real database would:
 *  - everything is async
 *  - every query is scoped to an organisation
 *  - results are COPIES, so changing a returned object can't silently
 *    change the stored data (a database never hands you its internals)
 */
import type {
  Client,
  ClientId,
  Job,
  JobId,
  JobPart,
  JobPartId,
  Member,
  MemberId,
  MileageTrip,
  MileageTripId,
  Receipt,
  ReceiptId,
  OrganisationId,
  RunningTimer,
  TimeEntry,
  TimeEntryId,
} from "@/types/domain";
import type {
  ClientInput,
  JobInput,
  MemberInput,
  MileageTripInput,
  Repositories,
  TimeEntryInput,
} from "../repositories";
import type { SampleDataset } from "./seed";

export interface SampleRepositoryOptions {
  /**
   * Runs before every read. The app passes Next.js's connection() here so
   * reads happen at request time, like a real database query. Tests pass
   * nothing, so this file has no dependency on Next.js at all.
   */
  beforeRead?: () => Promise<void>;
  /** Injectable for predictable tests. */
  now?: () => Date;
  newId?: () => string;
}

const copy = <T>(value: T): T => structuredClone(value);

/** Newest date first; on the same day, the later (higher) reading first. */
const newestTripFirst = (a: MileageTrip, b: MileageTrip) =>
  b.date.localeCompare(a.date) || b.endOdometer - a.endOdometer;

export function createSampleRepositories(
  store: SampleDataset,
  {
    beforeRead = async () => {},
    now = () => new Date(),
    newId = () => crypto.randomUUID(),
  }: SampleRepositoryOptions = {},
): Repositories {
  const inOrg =
    (orgId: OrganisationId) => (x: { organisationId: OrganisationId }) =>
      x.organisationId === orgId;

  const findClient = (orgId: OrganisationId, id: ClientId) =>
    store.clients.find((c) => c.id === id && c.organisationId === orgId);

  const findMember = (orgId: OrganisationId, id: MemberId) =>
    store.members.find((m) => m.id === id && m.organisationId === orgId);

  const findJob = (orgId: OrganisationId, id: JobId) =>
    store.jobs.find((j) => j.id === id && j.organisationId === orgId);

  const findPart = (orgId: OrganisationId, id: JobPartId) =>
    store.jobParts.find((p) => p.id === id && p.organisationId === orgId);

  const findEntry = (orgId: OrganisationId, id: TimeEntryId) =>
    store.timeEntries.find((e) => e.id === id && e.organisationId === orgId);

  const findReceipt = (orgId: OrganisationId, id: ReceiptId) =>
    store.receipts.find((r) => r.id === id && r.organisationId === orgId);

  const findTrip = (orgId: OrganisationId, id: MileageTripId) =>
    store.mileageTrips.find((t) => t.id === id && t.organisationId === orgId);

  return {
    organisations: {
      async get(orgId) {
        await beforeRead();
        return store.organisation.id === orgId
          ? copy(store.organisation)
          : null;
      },

      async update(orgId, input) {
        if (store.organisation.id !== orgId) return null;
        Object.assign(store.organisation, input);
        return copy(store.organisation);
      },
    },

    members: {
      async list(orgId) {
        await beforeRead();
        return copy(
          store.members
            .filter(inOrg(orgId))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const member = findMember(orgId, id);
        return member ? copy(member) : null;
      },

      async create(orgId, input: MemberInput) {
        const member: Member = {
          ...input,
          id: newId() as MemberId,
          organisationId: orgId,
          active: true,
          createdAt: now().toISOString(),
        };
        store.members.push(member);
        return copy(member);
      },

      async update(orgId, id, input) {
        const member = findMember(orgId, id);
        if (!member) return null;
        Object.assign(member, input);
        return copy(member);
      },

      async setActive(orgId, id, active) {
        const member = findMember(orgId, id);
        if (!member) return null;
        member.active = active;
        return copy(member);
      },
    },

    clients: {
      async list(orgId, { status = "active" } = {}) {
        await beforeRead();
        return copy(
          store.clients
            .filter(inOrg(orgId))
            .filter(
              (c) =>
                status === "all" ||
                (status === "archived" ? c.archived : !c.archived),
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const client = findClient(orgId, id);
        return client ? copy(client) : null;
      },

      async create(orgId, input: ClientInput) {
        const timestamp = now().toISOString();
        const client: Client = {
          ...input,
          id: newId() as ClientId,
          organisationId: orgId,
          archived: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.clients.push(client);
        return copy(client);
      },

      async update(orgId, id, input) {
        const client = findClient(orgId, id);
        if (!client) return null;
        Object.assign(client, input, { updatedAt: now().toISOString() });
        return copy(client);
      },

      async setArchived(orgId, id, archived) {
        const client = findClient(orgId, id);
        if (!client) return null;
        client.archived = archived;
        client.updatedAt = now().toISOString();
        return copy(client);
      },
    },

    jobs: {
      async list(orgId, { clientId, status } = {}) {
        await beforeRead();
        return copy(
          store.jobs
            .filter(inOrg(orgId))
            .filter((j) => !clientId || j.clientId === clientId)
            .filter((j) => !status || j.status === status)
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const job = findJob(orgId, id);
        return job ? copy(job) : null;
      },

      async create(orgId, input: JobInput) {
        const timestamp = now().toISOString();
        const job: Job = {
          ...input,
          id: newId() as JobId,
          organisationId: orgId,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.jobs.push(job);
        return copy(job);
      },

      async update(orgId, id, input) {
        const job = findJob(orgId, id);
        if (!job) return null;
        Object.assign(job, input, { updatedAt: now().toISOString() });
        return copy(job);
      },
    },

    jobParts: {
      async list(orgId, jobId) {
        await beforeRead();
        return copy(
          store.jobParts
            .filter((p) => p.organisationId === orgId && p.jobId === jobId)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const part = findPart(orgId, id);
        return part ? copy(part) : null;
      },

      async create(orgId, jobId, input) {
        const timestamp = now().toISOString();
        const part: JobPart = {
          ...input,
          id: newId() as JobPartId,
          organisationId: orgId,
          jobId,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.jobParts.push(part);
        return copy(part);
      },

      async update(orgId, id, input) {
        const part = findPart(orgId, id);
        if (!part) return null;
        Object.assign(part, input, { updatedAt: now().toISOString() });
        return copy(part);
      },

      async delete(orgId, id) {
        const before = store.jobParts.length;
        store.jobParts = store.jobParts.filter(
          (p) => !(p.id === id && p.organisationId === orgId),
        );
        return store.jobParts.length < before;
      },
    },

    timeEntries: {
      async list(orgId, { jobIds, memberId, from, to } = {}) {
        await beforeRead();
        const wanted = jobIds ? new Set(jobIds) : null;
        return copy(
          store.timeEntries
            .filter(inOrg(orgId))
            .filter((e) => !wanted || wanted.has(e.jobId))
            .filter((e) => !memberId || e.memberId === memberId)
            // ISO dates compare correctly as plain strings.
            .filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
            // Newest first, the order people usually want to see.
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                b.createdAt.localeCompare(a.createdAt),
            ),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const entry = findEntry(orgId, id);
        return entry ? copy(entry) : null;
      },

      async create(orgId, input: TimeEntryInput) {
        const timestamp = now().toISOString();
        const entry: TimeEntry = {
          ...input,
          id: newId() as TimeEntryId,
          organisationId: orgId,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.timeEntries.push(entry);
        return copy(entry);
      },

      async update(orgId, id, input) {
        const entry = findEntry(orgId, id);
        if (!entry) return null;
        Object.assign(entry, input, { updatedAt: now().toISOString() });
        return copy(entry);
      },

      async delete(orgId, id) {
        const index = store.timeEntries.findIndex(
          (e) => e.id === id && e.organisationId === orgId,
        );
        if (index === -1) return false;
        store.timeEntries.splice(index, 1);
        // Like the database: its "sent to Xero" record goes with it.
        store.xeroExports = store.xeroExports.filter(
          (x) => x.timeEntryId !== id,
        );
        return true;
      },
    },

    timers: {
      async get(orgId, memberId) {
        await beforeRead();
        const timer = store.timers.find(
          (t) => t.organisationId === orgId && t.memberId === memberId,
        );
        return timer ? copy(timer) : null;
      },

      async start(orgId, input) {
        // One timer per member: replace any existing one.
        store.timers = store.timers.filter(
          (t) => !(t.organisationId === orgId && t.memberId === input.memberId),
        );
        const timer: RunningTimer = { ...input, organisationId: orgId };
        store.timers.push(timer);
        return copy(timer);
      },

      async clear(orgId, memberId) {
        store.timers = store.timers.filter(
          (t) => !(t.organisationId === orgId && t.memberId === memberId),
        );
      },
    },

    mileage: {
      async listTrips(orgId, { memberId, jobId, from, to } = {}) {
        await beforeRead();
        return copy(
          store.mileageTrips
            .filter(inOrg(orgId))
            .filter((t) => !memberId || t.memberId === memberId)
            .filter((t) => !jobId || t.jobId === jobId)
            .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
            .sort(newestTripFirst),
        );
      },

      async getTrip(orgId, id) {
        await beforeRead();
        const trip = findTrip(orgId, id);
        return trip ? copy(trip) : null;
      },

      async latestTrip(orgId, memberId) {
        await beforeRead();
        const trips = store.mileageTrips
          .filter(inOrg(orgId))
          .filter((t) => t.memberId === memberId)
          .sort((a, b) => b.endOdometer - a.endOdometer);
        return trips[0] ? copy(trips[0]) : null;
      },

      async createTrip(orgId, input: MileageTripInput) {
        const timestamp = now().toISOString();
        const trip: MileageTrip = {
          ...input,
          id: newId() as MileageTripId,
          organisationId: orgId,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.mileageTrips.push(trip);
        return copy(trip);
      },

      async updateTrip(orgId, id, input) {
        const trip = findTrip(orgId, id);
        if (!trip) return null;
        Object.assign(trip, input, { updatedAt: now().toISOString() });
        return copy(trip);
      },

      async deleteTrip(orgId, id) {
        const index = store.mileageTrips.findIndex(
          (t) => t.id === id && t.organisationId === orgId,
        );
        if (index === -1) return false;
        store.mileageTrips.splice(index, 1);
        return true;
      },

      async getOpenTrip(orgId, memberId) {
        await beforeRead();
        const trip = store.openTrips.find(
          (t) => t.organisationId === orgId && t.memberId === memberId,
        );
        return trip ? copy(trip) : null;
      },

      async startOpenTrip(orgId, input) {
        // One open trip per member: replace any existing one.
        store.openTrips = store.openTrips.filter(
          (t) => !(t.organisationId === orgId && t.memberId === input.memberId),
        );
        const trip = { ...input, organisationId: orgId };
        store.openTrips.push(trip);
        return copy(trip);
      },

      async clearOpenTrip(orgId, memberId) {
        store.openTrips = store.openTrips.filter(
          (t) => !(t.organisationId === orgId && t.memberId === memberId),
        );
      },
    },

    receipts: {
      async list(orgId, { status } = {}) {
        await beforeRead();
        return copy(
          store.receipts
            .filter(inOrg(orgId))
            .filter((r) => !status || r.status === status)
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                b.createdAt.localeCompare(a.createdAt),
            ),
        );
      },

      async get(orgId, id) {
        await beforeRead();
        const receipt = findReceipt(orgId, id);
        return receipt ? copy(receipt) : null;
      },

      async create(orgId, id, input) {
        const timestamp = now().toISOString();
        const receipt: Receipt = {
          ...input,
          id,
          organisationId: orgId,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        store.receipts.push(receipt);
        return copy(receipt);
      },

      async update(orgId, id, details) {
        const receipt = findReceipt(orgId, id);
        if (!receipt) return null;
        Object.assign(receipt, details, { updatedAt: now().toISOString() });
        return copy(receipt);
      },

      async setStatus(orgId, id, status) {
        const receipt = findReceipt(orgId, id);
        if (!receipt) return null;
        Object.assign(receipt, { status, updatedAt: now().toISOString() });
        return copy(receipt);
      },

      async delete(orgId, id) {
        const receipt = findReceipt(orgId, id);
        if (!receipt) return null;
        store.receipts = store.receipts.filter((r) => r !== receipt);
        return copy(receipt);
      },
    },

    xeroConnections: {
      async get(orgId) {
        await beforeRead();
        const connection = store.xeroConnections.find(
          (c) => c.organisationId === orgId,
        );
        return connection ? copy(connection) : null;
      },

      async save(connection) {
        store.xeroConnections = store.xeroConnections.filter(
          (c) => c.organisationId !== connection.organisationId,
        );
        store.xeroConnections.push(copy(connection));
      },

      async remove(orgId) {
        store.xeroConnections = store.xeroConnections.filter(
          (c) => c.organisationId !== orgId,
        );
      },
    },

    xeroExports: {
      async listForJob(orgId, jobId) {
        await beforeRead();
        return copy(
          store.xeroExports.filter(
            (e) => e.organisationId === orgId && e.jobId === jobId,
          ),
        );
      },

      async record(orgId, exports) {
        // Like the database's unique rules: each entry (and each job's
        // fixed price) is recorded once.
        for (const e of exports) {
          const duplicate = store.xeroExports.some(
            (x) =>
              x.organisationId === orgId &&
              (e.timeEntryId
                ? x.timeEntryId === e.timeEntryId
                : x.timeEntryId === null && x.jobId === e.jobId),
          );
          if (!duplicate)
            store.xeroExports.push({ ...e, organisationId: orgId });
        }
      },
    },

    // Photos are kept in memory and served by /receipts/file (sample mode only).
    receiptFiles: {
      async upload(path, bytes, contentType) {
        store.receiptFiles[path] = { bytes: bytes.slice(), contentType };
      },

      async remove(paths) {
        for (const path of paths) delete store.receiptFiles[path];
      },

      async urls(paths) {
        return new Map(
          paths.map((p) => [p, `/receipts/file?path=${encodeURIComponent(p)}`]),
        );
      },
    },
  };
}
