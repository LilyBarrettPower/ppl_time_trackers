import "server-only";
import { repo } from "@/lib/data";
import { resolveDateRange, todayIn } from "@/lib/domain/dates";
import { buildReport } from "@/lib/domain/report";
import type { ClientId, JobId, Member, MemberId } from "@/types/domain";

/** Raw URL parameters (untrusted). */
export type ReportParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : undefined;

/**
 * Everything the reports page AND the CSV export need, from the same URL
 * parameters, so the download always matches what's on screen.
 */
export async function loadReport(member: Member, params: ReportParams) {
  const orgId = member.organisationId;
  const [organisation, members, clients, jobs] = await Promise.all([
    repo.organisations.get(orgId),
    repo.members.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.jobs.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  const today = todayIn(organisation.timezone);
  const range = resolveDateRange(
    { range: one(params.range), from: one(params.from), to: one(params.to) },
    today,
    "month",
  );

  // Only accept filter IDs that really exist in this organisation.
  const memberId = members.find((m) => m.id === one(params.member))?.id;
  const clientId = clients.find((c) => c.id === one(params.client))?.id;
  const jobIds = clientId
    ? jobs.filter((j) => j.clientId === clientId).map((j) => j.id)
    : undefined;

  const entries = await repo.timeEntries.list(orgId, {
    memberId: memberId as MemberId | undefined,
    from: range.from ?? undefined,
    to: range.to ?? undefined,
    jobIds,
  });

  // Fixed-price jobs need all-time hours for their effective rate.
  const fixedJobIds = [
    ...new Set(
      entries
        .map((e) => e.jobId)
        .filter((id) => jobs.find((j) => j.id === id)?.billingType === "fixed"),
    ),
  ] as JobId[];
  const fixedJobEntriesToDate = fixedJobIds.length
    ? await repo.timeEntries.list(orgId, { jobIds: fixedJobIds })
    : [];

  return {
    organisation,
    members,
    clients,
    jobs,
    entries,
    range,
    filters: {
      memberId: memberId as MemberId | undefined,
      clientId: clientId as ClientId | undefined,
    },
    report: buildReport({
      organisation,
      clients,
      jobs,
      members,
      entries,
      fixedJobEntriesToDate,
    }),
  };
}

/** The query string for a report (shared by tabs, filters and export link). */
export function reportQuery(parts: {
  range?: string;
  from?: string | null;
  to?: string | null;
  member?: string;
  client?: string;
}): string {
  const params = new URLSearchParams();
  if (parts.from && parts.to) {
    params.set("from", parts.from);
    params.set("to", parts.to);
  } else if (parts.range && parts.range !== "month") {
    params.set("range", parts.range);
  }
  if (parts.member) params.set("member", parts.member);
  if (parts.client) params.set("client", parts.client);
  const query = params.toString();
  return query ? `?${query}` : "";
}
