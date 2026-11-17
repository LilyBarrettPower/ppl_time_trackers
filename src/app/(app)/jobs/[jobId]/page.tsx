import {
  Clock,
  DollarSign,
  Gauge,
  Pencil,
  PiggyBank,
  Plus,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { JobBudget } from "@/components/jobs/job-budget";
import { JobRate } from "@/components/jobs/job-rate";
import { JobStatusBadge } from "@/components/jobs/job-status-badge";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { StatCard } from "@/components/ui/stat-card";
import { StartTimerButton } from "@/components/time/timer-controls";
import { TimeEntryRow } from "@/components/time/time-entry-row";
import { repo } from "@/lib/data";
import { summariseJob } from "@/lib/domain/billing";
import { calculateTotals, gstApplies } from "@/lib/domain/gst";
import { minutesToDays } from "@/lib/domain/time";
import { formatDays, formatDuration, formatMoney } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { JobId } from "@/types/domain";

export async function generateMetadata({
  params,
}: PageProps<"/jobs/[jobId]">): Promise<Metadata> {
  const { jobId } = await params;
  const member = await getCurrentMember();
  const job = await repo.jobs.get(member.organisationId, jobId as JobId);
  return { title: job?.name ?? "Job not found" };
}

export default async function JobPage({ params }: PageProps<"/jobs/[jobId]">) {
  const { jobId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const job = await repo.jobs.get(orgId, jobId as JobId);
  if (!job) notFound();

  const [organisation, client, entries, members] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.get(orgId, job.clientId),
    repo.timeEntries.list(orgId, { jobIds: [job.id] }),
    repo.members.list(orgId),
  ]);
  if (!organisation || !client) throw new Error("Job data is incomplete");

  const summary = summariseJob(job, entries);
  const totals = calculateTotals(summary.amountCents, {
    applies: gstApplies(organisation, client),
    rateBps: organisation.gstRateBps,
  });
  const money = (cents: number) => formatMoney(cents, client.currency);
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const billableDays = minutesToDays(
    summary.billableMinutes,
    organisation.hoursPerDay,
  );

  return (
    <>
      <BackLink href="/jobs">Jobs</BackLink>
      <PageHeader
        title={job.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/clients/${client.id}`}
              className="text-accent hover:underline"
            >
              {client.name}
            </Link>
            <BillingTypeBadge type={job.billingType} />
            <JobStatusBadge status={job.status} />
            {client.archived && <Badge tone="warning">Client archived</Badge>}
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/jobs/${job.id}/edit`} variant="secondary">
              <Pencil className="size-4" aria-hidden />
              Edit
            </ButtonLink>
            {job.status !== "completed" && !client.archived && (
              <>
                <StartTimerButton jobId={job.id} />
                <ButtonLink href={`/time/new?job=${job.id}`}>
                  <Plus className="size-4" aria-hidden />
                  Log time
                </ButtonLink>
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Billable (excl. GST)"
          value={money(summary.amountCents)}
          detail={
            job.billingType === "fixed"
              ? "Fixed price"
              : `+ ${money(totals.gstCents)} GST`
          }
          icon={<DollarSign />}
        />
        <StatCard
          label="Time logged"
          value={formatDuration(summary.totalMinutes)}
          detail={
            job.billingType === "day"
              ? `${formatDays(billableDays)} billable`
              : `${formatDuration(summary.billableMinutes)} billable`
          }
          icon={<Clock />}
        />
        <StatCard
          label="Effective rate"
          value={
            summary.effectiveHourlyRateCents === null
              ? "—"
              : `${money(summary.effectiveHourlyRateCents)}/hr`
          }
          detail="Amount ÷ all hours worked"
          icon={<Gauge />}
        />
        <StatCard
          label="Budget left"
          value={
            summary.budgetRemainingCents === null
              ? "—"
              : money(summary.budgetRemainingCents)
          }
          detail={
            job.budgetCents === null
              ? "No budget set"
              : `of ${money(job.budgetCents)}`
          }
          icon={<PiggyBank />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Time entries"
              description={`${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
            />
            {entries.length === 0 ? (
              <CardContent className="text-sm text-muted">
                No time logged yet.
              </CardContent>
            ) : (
              <ul className="divide-y divide-border">
                {entries.map((entry) => (
                  <TimeEntryRow
                    key={entry.id}
                    entry={entry}
                    memberName={memberName.get(entry.memberId) ?? "Unknown"}
                    currency={client.currency}
                    href={`/time/${entry.id}/edit`}
                  />
                ))}
              </ul>
            )}
          </Card>

          {job.description && (
            <Card>
              <CardHeader title="Description" />
              <CardContent>
                <p className="text-sm whitespace-pre-line">{job.description}</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Billing" />
            <CardContent>
              <dl className="space-y-3 text-sm">
                <Detail label="Rate">
                  <JobRate
                    job={job}
                    client={client}
                    organisation={organisation}
                  />
                </Detail>
                {job.billingType === "day" && (
                  <Detail label="Day length">
                    {organisation.hoursPerDay} hours
                  </Detail>
                )}
                {job.budgetCents !== null && (
                  <Detail label="Budget">
                    <JobBudget
                      usedCents={summary.amountCents}
                      budgetCents={job.budgetCents}
                      currency={client.currency}
                    />
                  </Detail>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Totals"
              description="Everything logged on this job"
            />
            <CardContent>
              <GstTotalsTable totals={totals} currency={client.currency} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
