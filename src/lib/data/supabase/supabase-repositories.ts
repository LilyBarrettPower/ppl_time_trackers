/**
 * The Supabase implementation of the repositories: the same contract as
 * the sample data, backed by Postgres.
 *
 * Every query runs AS THE LOGGED-IN USER, so row-level security already
 * limits it to their organisation. We still add .eq("organisation_id", …)
 * to every query: belt and braces, and it makes the intent obvious.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Repositories } from "../repositories";
import {
  fromClientInput,
  fromJobInput,
  fromMemberInput,
  fromOrganisationInput,
  fromTimeEntryInput,
  toClient,
  toJob,
  toMember,
  toJobPart,
  fromJobPartInput,
  toMileageTrip,
  toOpenTrip,
  toReceipt,
  toXeroConnection,
  toXeroExport,
  fromXeroConnection,
  fromReceiptDetails,
  fromReceiptInput,
  fromMileageTripInput,
  toOrganisation,
  toRunningTimer,
  toTimeEntry,
  type ClientRow,
  type JobRow,
  type JobPartRow,
  type MemberRow,
  type MileageTripRow,
  type OpenTripRow,
  type ReceiptRow,
  type XeroConnectionRow,
  type XeroExportRow,
  type OrganisationRow,
  type RunningTimerRow,
  type TimeEntryRow,
} from "./mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const RECEIPTS_BUCKET = "receipts";
/** Photo links last an hour: long enough to look through receipts. */
const SIGNED_URL_SECONDS = 60 * 60;

/** Supabase returns { data, error } instead of throwing; turn errors into exceptions. */
function check<T>(result: { data: T; error: PostgrestError | null }): T {
  if (result.error) {
    throw new Error(`Database error: ${result.error.message}`, {
      cause: result.error,
    });
  }
  return result.data;
}

/** For .single(): exactly one row is expected (Supabase errors if there is none). */
function one<T>(result: { data: T | null; error: PostgrestError | null }): T {
  const data = check(result);
  if (data === null) throw new Error("Database error: no row returned");
  return data;
}

/**
 * Supabase returns at most 1,000 rows per request by default. A report over
 * a busy year could have more time entries than that, and they'd be cut
 * off WITHOUT any error. So read in pages until a page comes back short.
 */
const PAGE_SIZE = 1000;
async function fetchAll<R>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: R[] | null; error: PostgrestError | null }>,
): Promise<R[]> {
  const rows: R[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const batch = check(await page(from, from + PAGE_SIZE - 1)) ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

export function createSupabaseRepositories(
  /** Called per query, so each request uses its own logged-in client. */
  getClient: () => Promise<SupabaseClient>,
): Repositories {
  const db = async () => await getClient();

  return {
    organisations: {
      async get(orgId) {
        const row = check(
          await (
            await db()
          )
            .from("organisations")
            .select("*")
            .eq("id", orgId)
            .maybeSingle<OrganisationRow>(),
        );
        return row ? toOrganisation(row) : null;
      },

      async update(orgId, input) {
        const row = check(
          await (
            await db()
          )
            .from("organisations")
            .update(fromOrganisationInput(input))
            .eq("id", orgId)
            .select()
            .maybeSingle<OrganisationRow>(),
        );
        return row ? toOrganisation(row) : null;
      },
    },

    members: {
      async list(orgId) {
        const rows = check(
          await (
            await db()
          )
            .from("members")
            .select("*")
            .eq("organisation_id", orgId)
            .order("name")
            .returns<MemberRow[]>(),
        );
        return (rows ?? []).map(toMember);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("members")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<MemberRow>(),
        );
        return row ? toMember(row) : null;
      },

      async create(orgId, input, { userId } = {}) {
        const row = one(
          await (
            await db()
          )
            .from("members")
            .insert({
              ...fromMemberInput(input),
              organisation_id: orgId,
              user_id: userId ?? null,
            })
            .select()
            .single<MemberRow>(),
        );
        return toMember(row);
      },

      async update(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("members")
            .update(fromMemberInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<MemberRow>(),
        );
        return row ? toMember(row) : null;
      },

      async setActive(orgId, id, active) {
        const row = check(
          await (
            await db()
          )
            .from("members")
            .update({ active })
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<MemberRow>(),
        );
        return row ? toMember(row) : null;
      },
    },

    clients: {
      async list(orgId, { status = "active" } = {}) {
        let query = (await db())
          .from("clients")
          .select("*")
          .eq("organisation_id", orgId);
        if (status !== "all")
          query = query.eq("archived", status === "archived");
        const rows = check(await query.order("name").returns<ClientRow[]>());
        return (rows ?? []).map(toClient);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("clients")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<ClientRow>(),
        );
        return row ? toClient(row) : null;
      },

      async create(orgId, input) {
        const row = one(
          await (
            await db()
          )
            .from("clients")
            .insert({ ...fromClientInput(input), organisation_id: orgId })
            .select()
            .single<ClientRow>(),
        );
        return toClient(row);
      },

      async update(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("clients")
            .update(fromClientInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<ClientRow>(),
        );
        return row ? toClient(row) : null;
      },

      async setArchived(orgId, id, archived) {
        const row = check(
          await (
            await db()
          )
            .from("clients")
            .update({ archived })
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<ClientRow>(),
        );
        return row ? toClient(row) : null;
      },
    },

    jobs: {
      async list(orgId, { clientId, status } = {}) {
        let query = (await db())
          .from("jobs")
          .select("*")
          .eq("organisation_id", orgId);
        if (clientId) query = query.eq("client_id", clientId);
        if (status) query = query.eq("status", status);
        const rows = check(await query.order("name").returns<JobRow[]>());
        return (rows ?? []).map(toJob);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("jobs")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<JobRow>(),
        );
        return row ? toJob(row) : null;
      },

      async create(orgId, input) {
        const row = one(
          await (
            await db()
          )
            .from("jobs")
            .insert({ ...fromJobInput(input), organisation_id: orgId })
            .select()
            .single<JobRow>(),
        );
        return toJob(row);
      },

      async update(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("jobs")
            .update(fromJobInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<JobRow>(),
        );
        return row ? toJob(row) : null;
      },
    },

    jobParts: {
      async list(orgId, jobId) {
        const client = await db();
        const rows = await fetchAll<JobPartRow>((start, end) =>
          client
            .from("job_parts")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("job_id", jobId)
            .order("created_at")
            .order("id")
            .range(start, end),
        );
        return rows.map(toJobPart);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("job_parts")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<JobPartRow>(),
        );
        return row ? toJobPart(row) : null;
      },

      async create(orgId, jobId, input) {
        const row = one(
          await (
            await db()
          )
            .from("job_parts")
            .insert({
              ...fromJobPartInput(input),
              organisation_id: orgId,
              job_id: jobId,
            })
            .select()
            .single<JobPartRow>(),
        );
        return toJobPart(row);
      },

      async update(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("job_parts")
            .update(fromJobPartInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<JobPartRow>(),
        );
        return row ? toJobPart(row) : null;
      },

      async delete(orgId, id) {
        const rows = check(
          await (
            await db()
          )
            .from("job_parts")
            .delete()
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select("id"),
        );
        return (rows ?? []).length > 0;
      },
    },

    timeEntries: {
      async list(orgId, { jobIds, memberId, from, to } = {}) {
        // An empty job list means "no jobs match", so no entries.
        if (jobIds && jobIds.length === 0) return [];
        const client = await db();
        const rows = await fetchAll<TimeEntryRow>((start, end) => {
          let query = client
            .from("time_entries")
            .select("*")
            .eq("organisation_id", orgId);
          if (jobIds) query = query.in("job_id", [...jobIds]);
          if (memberId) query = query.eq("member_id", memberId);
          if (from) query = query.gte("date", from);
          if (to) query = query.lte("date", to);
          return query
            .order("date", { ascending: false })
            .order("created_at", { ascending: false })
            .order("id") // a stable order, so pages never overlap
            .range(start, end);
        });
        return (rows ?? []).map(toTimeEntry);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("time_entries")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<TimeEntryRow>(),
        );
        return row ? toTimeEntry(row) : null;
      },

      async create(orgId, input) {
        const row = one(
          await (
            await db()
          )
            .from("time_entries")
            .insert({ ...fromTimeEntryInput(input), organisation_id: orgId })
            .select()
            .single<TimeEntryRow>(),
        );
        return toTimeEntry(row);
      },

      async update(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("time_entries")
            .update(fromTimeEntryInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<TimeEntryRow>(),
        );
        return row ? toTimeEntry(row) : null;
      },

      async delete(orgId, id) {
        const rows = check(
          await (
            await db()
          )
            .from("time_entries")
            .delete()
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select("id"),
        );
        return (rows ?? []).length > 0;
      },
    },

    timers: {
      async get(orgId, memberId) {
        const row = check(
          await (
            await db()
          )
            .from("running_timers")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("member_id", memberId)
            .maybeSingle<RunningTimerRow>(),
        );
        return row ? toRunningTimer(row) : null;
      },

      async start(orgId, timer) {
        // upsert = insert, or replace the member's existing timer.
        const row = one(
          await (
            await db()
          )
            .from("running_timers")
            .upsert({
              member_id: timer.memberId,
              organisation_id: orgId,
              job_id: timer.jobId,
              description: timer.description,
              started_at: timer.startedAt,
            })
            .select()
            .single<RunningTimerRow>(),
        );
        return toRunningTimer(row);
      },

      async clear(orgId, memberId) {
        check(
          await (
            await db()
          )
            .from("running_timers")
            .delete()
            .eq("organisation_id", orgId)
            .eq("member_id", memberId),
        );
      },
    },

    mileage: {
      async listTrips(orgId, { memberId, jobId, from, to } = {}) {
        const client = await db();
        const rows = await fetchAll<MileageTripRow>((start, end) => {
          let query = client
            .from("mileage_trips")
            .select("*")
            .eq("organisation_id", orgId);
          if (memberId) query = query.eq("member_id", memberId);
          if (jobId) query = query.eq("job_id", jobId);
          if (from) query = query.gte("date", from);
          if (to) query = query.lte("date", to);
          return query
            .order("date", { ascending: false })
            .order("end_odometer", { ascending: false })
            .order("id")
            .range(start, end);
        });
        return rows.map(toMileageTrip);
      },

      async getTrip(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("mileage_trips")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<MileageTripRow>(),
        );
        return row ? toMileageTrip(row) : null;
      },

      async latestTrip(orgId, memberId) {
        const row = check(
          await (
            await db()
          )
            .from("mileage_trips")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("member_id", memberId)
            .order("end_odometer", { ascending: false })
            .limit(1)
            .maybeSingle<MileageTripRow>(),
        );
        return row ? toMileageTrip(row) : null;
      },

      async createTrip(orgId, input) {
        const row = one(
          await (
            await db()
          )
            .from("mileage_trips")
            .insert({ ...fromMileageTripInput(input), organisation_id: orgId })
            .select()
            .single<MileageTripRow>(),
        );
        return toMileageTrip(row);
      },

      async updateTrip(orgId, id, input) {
        const row = check(
          await (
            await db()
          )
            .from("mileage_trips")
            .update(fromMileageTripInput(input))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<MileageTripRow>(),
        );
        return row ? toMileageTrip(row) : null;
      },

      async deleteTrip(orgId, id) {
        const rows = check(
          await (
            await db()
          )
            .from("mileage_trips")
            .delete()
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select("id"),
        );
        return (rows ?? []).length > 0;
      },

      async getOpenTrip(orgId, memberId) {
        const row = check(
          await (
            await db()
          )
            .from("open_trips")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("member_id", memberId)
            .maybeSingle<OpenTripRow>(),
        );
        return row ? toOpenTrip(row) : null;
      },

      async startOpenTrip(orgId, trip) {
        // upsert = insert, or replace the member's open trip.
        const row = one(
          await (
            await db()
          )
            .from("open_trips")
            .upsert({
              member_id: trip.memberId,
              organisation_id: orgId,
              job_id: trip.jobId,
              date: trip.date,
              start_odometer: trip.startOdometer,
              purpose: trip.purpose,
              started_at: trip.startedAt,
            })
            .select()
            .single<OpenTripRow>(),
        );
        return toOpenTrip(row);
      },

      async clearOpenTrip(orgId, memberId) {
        check(
          await (
            await db()
          )
            .from("open_trips")
            .delete()
            .eq("organisation_id", orgId)
            .eq("member_id", memberId),
        );
      },
    },

    receipts: {
      async list(orgId, { status } = {}) {
        const client = await db();
        const rows = await fetchAll<ReceiptRow>((start, end) => {
          let query = client
            .from("receipts")
            .select("*")
            .eq("organisation_id", orgId);
          if (status) query = query.eq("status", status);
          return query
            .order("date", { ascending: false })
            .order("created_at", { ascending: false })
            .order("id")
            .range(start, end);
        });
        return rows.map(toReceipt);
      },

      async get(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("receipts")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("id", id)
            .maybeSingle<ReceiptRow>(),
        );
        return row ? toReceipt(row) : null;
      },

      async create(orgId, id, input) {
        const row = one(
          await (
            await db()
          )
            .from("receipts")
            .insert({ ...fromReceiptInput(input), id, organisation_id: orgId })
            .select()
            .single<ReceiptRow>(),
        );
        return toReceipt(row);
      },

      async update(orgId, id, details) {
        const row = check(
          await (
            await db()
          )
            .from("receipts")
            .update(fromReceiptDetails(details))
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<ReceiptRow>(),
        );
        return row ? toReceipt(row) : null;
      },

      async setStatus(orgId, id, status) {
        const row = check(
          await (
            await db()
          )
            .from("receipts")
            .update({ status })
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<ReceiptRow>(),
        );
        return row ? toReceipt(row) : null;
      },

      async delete(orgId, id) {
        const row = check(
          await (
            await db()
          )
            .from("receipts")
            .delete()
            .eq("organisation_id", orgId)
            .eq("id", id)
            .select()
            .maybeSingle<ReceiptRow>(),
        );
        return row ? toReceipt(row) : null;
      },
    },

    // The connection holds Xero's access keys, so the table has no access
    // for logged-in users at all; only the server's secret key can use it.
    // Every query here therefore filters by organisation itself.
    xeroConnections: {
      async get(orgId) {
        const row = check(
          await createSupabaseAdminClient()
            .from("xero_connections")
            .select("*")
            .eq("organisation_id", orgId)
            .maybeSingle<XeroConnectionRow>(),
        );
        return row ? toXeroConnection(row) : null;
      },

      async save(connection) {
        check(
          await createSupabaseAdminClient()
            .from("xero_connections")
            .upsert(fromXeroConnection(connection)),
        );
      },

      async remove(orgId) {
        check(
          await createSupabaseAdminClient()
            .from("xero_connections")
            .delete()
            .eq("organisation_id", orgId),
        );
      },
    },

    xeroExports: {
      async listForJob(orgId, jobId) {
        const client = await db();
        const rows = await fetchAll<XeroExportRow>((start, end) =>
          client
            .from("xero_exports")
            .select("*")
            .eq("organisation_id", orgId)
            .eq("job_id", jobId)
            .order("sent_at")
            .order("id")
            .range(start, end),
        );
        return rows.map(toXeroExport);
      },

      async record(orgId, exports) {
        if (exports.length === 0) return;
        check(
          await (await db()).from("xero_exports").insert(
            exports.map((e) => ({
              organisation_id: orgId,
              job_id: e.jobId,
              time_entry_id: e.timeEntryId,
              invoice_id: e.invoiceId,
              invoice_number: e.invoiceNumber,
              sent_at: e.sentAt,
            })),
          ),
        );
      },
    },

    // Photos live in the private "receipts" Storage bucket. Its policies
    // only allow paths in the caller's own organisation folder.
    receiptFiles: {
      async upload(path, bytes, contentType) {
        const { error } = await (
          await db()
        ).storage
          .from(RECEIPTS_BUCKET)
          .upload(path, bytes, { contentType, upsert: false });
        if (error) throw new Error(`Storage error: ${error.message}`);
      },

      async remove(paths) {
        if (paths.length === 0) return;
        const { error } = await (
          await db()
        ).storage
          .from(RECEIPTS_BUCKET)
          .remove([...paths]);
        if (error) throw new Error(`Storage error: ${error.message}`);
      },

      async urls(paths) {
        if (paths.length === 0) return new Map();
        const { data, error } = await (
          await db()
        ).storage
          .from(RECEIPTS_BUCKET)
          .createSignedUrls([...paths], SIGNED_URL_SECONDS);
        if (error) throw new Error(`Storage error: ${error.message}`);
        return new Map(
          (data ?? []).flatMap((d) =>
            d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [],
          ),
        );
      },
    },
  };
}
