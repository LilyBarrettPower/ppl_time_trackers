import type {
  Client,
  ClientId,
  Job,
  JobId,
  Minutes,
  Organisation,
  TimeEntry,
} from "@/types/domain";
import { summariseJob, type JobSummary } from "./billing";
import { calculateTotals, gstApplies, type GstTotals } from "./gst";

/** Group items into a Map by a key, e.g. time entries by job. */
export function groupBy<T, K>(
  items: readonly T[],
  key: (item: T) => K,
): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = map.get(k);
    if (group) group.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export interface ClientSummary {
  clientId: ClientId;
  jobCount: number;
  activeJobCount: number;
  totalMinutes: Minutes;
  /** Excl. GST, GST and incl. GST, using this client's GST treatment. */
  totals: GstTotals;
  /** Per-job breakdown, keyed by job ID. */
  jobs: Map<JobId, JobSummary>;
}

/**
 * Billing summary for one client across all its jobs.
 *
 * @param jobs    the client's jobs (others are ignored)
 * @param entries time entries (only those on the client's jobs are used)
 */
export function summariseClient(
  organisation: Pick<Organisation, "gstRegistered" | "gstRateBps">,
  client: Pick<Client, "id" | "gstApplies">,
  jobs: readonly Job[],
  entries: readonly TimeEntry[],
): ClientSummary {
  const clientJobs = jobs.filter((j) => j.clientId === client.id);
  const entriesByJob = groupBy(entries, (e) => e.jobId);

  const jobSummaries = new Map<JobId, JobSummary>();
  let subtotal = 0;
  let totalMinutes = 0;
  for (const job of clientJobs) {
    const summary = summariseJob(job, entriesByJob.get(job.id) ?? []);
    jobSummaries.set(job.id, summary);
    subtotal += summary.amountCents;
    totalMinutes += summary.totalMinutes;
  }

  return {
    clientId: client.id,
    jobCount: clientJobs.length,
    activeJobCount: clientJobs.filter((j) => j.status === "active").length,
    totalMinutes,
    totals: calculateTotals(subtotal, {
      applies: gstApplies(organisation, client),
      rateBps: organisation.gstRateBps,
    }),
    jobs: jobSummaries,
  };
}
