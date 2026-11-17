import { Clock, DollarSign, Plus, Timer } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { SelectFilter } from "@/components/ui/select-filter";
import { StatCard } from "@/components/ui/stat-card";
import { buildJobOptions } from "@/components/time/job-options";
import { TimerPanel } from "@/components/time/timer-panel";
import { TimeEntryRow } from "@/components/time/time-entry-row";
import { repo } from "@/lib/data";
import { calculateEntryAmount } from "@/lib/domain/billing";
import {
  DATE_RANGES,
  rangeFor,
  todayIn,
  type DateRangePreset,
} from "@/lib/domain/dates";
import { groupBy } from "@/lib/domain/reporting";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { MemberId } from "@/types/domain";

export const metadata = { title: "Time" };

/** Build a /time URL, leaving out defaults to keep URLs tidy. */
function timeHref(range: string, member: string) {
  const params = new URLSearchParams();
  if (range !== "week") params.set("range", range);
  if (member !== "all") params.set("member", member);
  const query = params.toString();
  return query ? `/time?${query}` : "/time";
}

export default async function TimePage({ searchParams }: PageProps<"/time">) {
  const query = await searchParams;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, members] = await Promise.all([
    repo.organisations.get(orgId),
    repo.members.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // URL values are untrusted: only accept ones we recognise.
  const preset: DateRangePreset = DATE_RANGES.some(
    (r) => r.value === query.range,
  )
    ? (query.range as DateRangePreset)
    : "week";
  const memberParam = typeof query.member === "string" ? query.member : "all";
  const memberId =
    memberParam === "me"
      ? member.id
      : members.find((m) => m.id === memberParam)?.id;

  // "Today" in the business's time zone, not the server's.
  const today = todayIn(organisation.timezone);
  const range = rangeFor(preset, today);

  const [entries, jobs, clients, timer] = await Promise.all([
    repo.timeEntries.list(orgId, {
      memberId: memberId as MemberId | undefined,
      from: range?.from,
      to: range?.to,
    }),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.timers.get(orgId, member.id),
  ]);

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const jobOptions = buildJobOptions(jobs, clients, organisation);

  const runningJob = timer ? jobById.get(timer.jobId) : undefined;
  const running = timer
    ? {
        startedAt: timer.startedAt,
        description: timer.description,
        jobName: runningJob?.name ?? "Unknown job",
        clientName:
          (runningJob && clientById.get(runningJob.clientId)?.name) ?? "",
      }
    : null;

  // ─── Summary ───
  const sum = (list: typeof entries) =>
    list.reduce((s, e) => s + e.durationMinutes, 0);
  const totalMinutes = sum(entries);
  const billableMinutes = sum(entries.filter((e) => e.billable));
  const amountCents = entries.reduce((s, e) => s + calculateEntryAmount(e), 0);

  const days = [...groupBy(entries, (e) => e.date).entries()]; // newest first

  return (
    <>
      <PageHeader
        title="Time"
        description={
          range
            ? `${formatDate(range.from)} to ${formatDate(range.to)}`
            : "All time"
        }
        actions={
          <ButtonLink href="/time/new">
            <Plus className="size-4" aria-hidden />
            Log time
          </ButtonLink>
        }
      />

      <TimerPanel running={running} jobs={jobOptions} />

      <div className="mt-6 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          label="Date range"
          tabs={DATE_RANGES.map((r) => ({
            href: timeHref(r.value, memberParam),
            label: r.label,
            active: preset === r.value,
          }))}
        />
        <SelectFilter
          action="/time"
          name="member"
          label="Filter by team member"
          selected={
            memberId === member.id && memberParam === "me"
              ? "me"
              : (memberId ?? "all")
          }
          keep={preset === "week" ? {} : { range: preset }}
          options={[
            { value: "all", label: "Everyone" },
            { value: "me", label: `Just me (${member.name.split(" ")[0]})` },
            ...members.map((m) => ({ value: m.id, label: m.name })),
          ]}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard
          label="Time logged"
          value={formatDuration(totalMinutes)}
          icon={<Clock />}
        />
        <StatCard
          label="Billable time"
          value={formatDuration(billableMinutes)}
          detail={`${formatDuration(totalMinutes - billableMinutes)} non-billable`}
          icon={<Timer />}
        />
        <StatCard
          label="Billable (excl. GST)"
          value={formatMoney(amountCents)}
          detail="Hourly & day-rate work"
          icon={<DollarSign />}
        />
      </div>

      {days.length === 0 ? (
        <EmptyState
          icon={<Clock />}
          title="No time logged in this period"
          description="Start the timer above or log time manually."
          action={<ButtonLink href="/time/new">Log time</ButtonLink>}
        />
      ) : (
        <div className="space-y-6">
          {days.map(([date, dayEntries]) => (
            <section key={date} aria-label={formatDate(date)}>
              <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm">
                <span className="font-semibold">
                  {date === today ? "Today" : formatDate(date)}
                </span>
                <span className="text-muted tabular-nums">
                  {formatDuration(sum(dayEntries))}
                </span>
              </h2>
              <Card>
                <ul className="divide-y divide-border">
                  {dayEntries.map((entry) => {
                    const job = jobById.get(entry.jobId);
                    const client = job && clientById.get(job.clientId);
                    return (
                      <TimeEntryRow
                        key={entry.id}
                        entry={entry}
                        showDate={false}
                        context={
                          job && client
                            ? `${job.name} · ${client.name}`
                            : undefined
                        }
                        memberName={memberName.get(entry.memberId) ?? "Unknown"}
                        currency={client?.currency}
                        href={`/time/${entry.id}/edit`}
                      />
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
