import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  Clock,
  DollarSign,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { WeekChart, type DayTotal } from "@/components/dashboard/week-chart";
import { JobBudget } from "@/components/jobs/job-budget";
import { PageHeader } from "@/components/layout/page-header";
import { TimeEntryRow } from "@/components/time/time-entry-row";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { StatCard } from "@/components/ui/stat-card";
import { repo } from "@/lib/data";
import { summariseJob } from "@/lib/domain/billing";
import { addDays, rangeFor, todayIn } from "@/lib/domain/dates";
import { buildReport } from "@/lib/domain/report";
import { groupBy } from "@/lib/domain/reporting";
import { formatDuration, formatMoney } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";

export const metadata = { title: "Dashboard" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The team's week and month at a glance. Detailed breakdowns live on the
 * Reports page; this page answers "how are we tracking right now?".
 */
export default async function DashboardPage() {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, clients, jobs, members] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.jobs.list(orgId),
    repo.members.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // Dates in the business's time zone.
  const today = todayIn(organisation.timezone);
  const week = rangeFor("week", today)!;
  const month = rangeFor("month", today)!;

  // One query for the month (or longer, if the week spills into last month),
  // then split it, rather than querying twice.
  const from = week.from < month.from ? week.from : month.from;
  const to = week.to > month.to ? week.to : month.to;
  const [entries, allEntries] = await Promise.all([
    repo.timeEntries.list(orgId, { from, to }),
    repo.timeEntries.list(orgId), // for budgets and recent time
  ]);

  const inRange = (r: { from: string; to: string }) =>
    entries.filter((e) => e.date >= r.from && e.date <= r.to);
  const base = { organisation, clients, jobs, members };
  const weekReport = buildReport({ ...base, entries: inRange(week) });
  const monthReport = buildReport({ ...base, entries: inRange(month) });
  const nzd = (r: typeof weekReport) =>
    r.byCurrency.find((t) => t.currency === organisation.currency) ?? {
      subtotalCents: 0,
      gstCents: 0,
      totalCents: 0,
    };
  const weekTotals = nzd(weekReport);
  const monthTotals = nzd(monthReport);

  // ─── Chart: team hours per day this week ───
  const byDate = groupBy(inRange(week), (e) => e.date);
  const days: DayTotal[] = WEEKDAYS.map((label, i) => {
    const date = addDays(week.from, i);
    return {
      date,
      label,
      minutes: (byDate.get(date) ?? []).reduce(
        (s, e) => s + e.durationMinutes,
        0,
      ),
    };
  });

  // ─── Budgets: active jobs with a budget, most used first ───
  const entriesByJob = groupBy(allEntries, (e) => e.jobId);
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const budgets = jobs
    .filter((j) => j.status === "active" && j.budgetCents !== null)
    .map((job) => {
      const used = summariseJob(
        job,
        entriesByJob.get(job.id) ?? [],
      ).amountCents;
      return {
        job,
        client: clientById.get(job.clientId)!,
        used,
        ratio: used / job.budgetCents!,
      };
    })
    .sort((a, b) => b.ratio - a.ratio);

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const memberById = new Map(members.map((m) => [m.id, m]));
  const recentEntries = allEntries.slice(0, 5);
  const activeJobs = jobs.filter((j) => j.status === "active");
  const firstName = member.name.split(" ")[0];
  const otherCurrencies = monthReport.byCurrency.length > 1;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Kia ora, ${firstName}. Here's how the team is tracking.`}
        actions={
          <ButtonLink href="/time/new">
            <Plus className="size-4" aria-hidden />
            Log time
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="This week"
          value={formatDuration(weekReport.totalMinutes)}
          detail={`${formatDuration(weekReport.billableMinutes)} billable`}
          icon={<Clock />}
        />
        <StatCard
          label="Billed this week"
          value={formatMoney(weekTotals.subtotalCents)}
          detail="Excl. GST · hourly & day-rate"
          icon={<DollarSign />}
        />
        <StatCard
          label="Billed this month"
          value={formatMoney(monthTotals.subtotalCents)}
          detail={`${formatMoney(monthTotals.totalCents)} incl. GST`}
          icon={<CalendarDays />}
        />
        <StatCard
          label="Active jobs"
          value={activeJobs.length}
          detail={`${clients.filter((c) => !c.archived).length} active clients`}
          icon={<Briefcase />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Team hours this week"
            description={`${formatDuration(weekReport.totalMinutes)} logged, Monday to Sunday`}
          />
          <CardContent className="pt-8">
            <WeekChart days={days} today={today} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="This month"
            description="Hourly & day-rate work"
            action={
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
              >
                Report <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          <CardContent className="space-y-3">
            <GstTotalsTable totals={monthTotals} />
            {otherCurrencies && (
              <p className="text-xs text-muted">
                Other currencies are shown separately on the Reports page.
              </p>
            )}
            {monthReport.fixedJobs.length > 0 && (
              <p className="text-xs text-muted">
                Fixed-price jobs aren&apos;t included; see Reports.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent time"
            action={
              <Link
                href="/time"
                className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
              >
                All time <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          <ul className="divide-y divide-border">
            {recentEntries.map((entry) => {
              const job = jobById.get(entry.jobId);
              const client = job && clientById.get(job.clientId);
              return (
                <TimeEntryRow
                  key={entry.id}
                  entry={entry}
                  context={
                    job && client ? `${job.name} · ${client.name}` : undefined
                  }
                  memberName={memberById.get(entry.memberId)?.name ?? "Unknown"}
                  currency={client?.currency}
                  href={`/time/${entry.id}/edit`}
                />
              );
            })}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Budgets" description="Active jobs with a budget" />
          {budgets.length === 0 ? (
            <CardContent className="text-sm text-muted">
              No active jobs have a budget.
            </CardContent>
          ) : (
            <ul className="divide-y divide-border">
              {budgets.map(({ job, client, used, ratio }) => (
                <li key={job.id}>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="block space-y-2 px-4 py-3 hover:bg-subtle sm:px-5"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">
                        {job.name}
                      </span>
                      {ratio > 1 ? (
                        <Badge tone="danger">Over budget</Badge>
                      ) : ratio >= 0.8 ? (
                        <Badge tone="warning">Nearly used</Badge>
                      ) : null}
                    </span>
                    <JobBudget
                      usedCents={used}
                      budgetCents={job.budgetCents!}
                      currency={client.currency}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
