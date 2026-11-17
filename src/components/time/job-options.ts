import { resolveRate } from "@/lib/domain/billing";
import type {
  BillingType,
  Cents,
  Client,
  CurrencyCode,
  Job,
  Organisation,
} from "@/types/domain";

/** What the time forms need to know about each job they can offer. */
export interface JobOption {
  id: string;
  name: string;
  clientName: string;
  billingType: BillingType;
  /** The rate a new entry would get (null for fixed or no rate set). */
  rateCents: Cents | null;
  currency: CurrencyCode;
}

/**
 * Jobs that time can be logged against: not completed, and whose client
 * isn't archived. `include` keeps specific jobs regardless (e.g. the job
 * an entry being edited is already on). Sorted by client, then job.
 */
export function buildJobOptions(
  jobs: readonly Job[],
  clients: readonly Client[],
  organisation: Pick<
    Organisation,
    "defaultHourlyRateCents" | "defaultDayRateCents" | "hoursPerDay"
  >,
  include: readonly string[] = [],
): JobOption[] {
  const clientById = new Map(clients.map((c) => [c.id, c]));
  return jobs
    .flatMap((job): JobOption[] => {
      const client = clientById.get(job.clientId);
      if (!client) return [];
      const usable = job.status !== "completed" && !client.archived;
      if (!usable && !include.includes(job.id)) return [];
      return [
        {
          id: job.id,
          name: job.name,
          clientName: client.name,
          billingType: job.billingType,
          rateCents: resolveRate({ job, client, organisation }).rateCents,
          currency: client.currency,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.clientName.localeCompare(b.clientName) ||
        a.name.localeCompare(b.name),
    );
}

/** Group options by client, for <optgroup>s. */
export function groupByClient(options: readonly JobOption[]) {
  const groups = new Map<string, JobOption[]>();
  for (const o of options) {
    groups.set(o.clientName, [...(groups.get(o.clientName) ?? []), o]);
  }
  return [...groups.entries()];
}
