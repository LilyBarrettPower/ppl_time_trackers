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
import { ExportJobPdfButton } from "@/components/jobs/export-job-pdf-button";
import { SendToXeroButton } from "@/components/jobs/send-to-xero";
import { JobBudget } from "@/components/jobs/job-budget";
import { JobParts } from "@/components/jobs/job-parts";
import { JobRate } from "@/components/jobs/job-rate";
import { JobStatusBadge } from "@/components/jobs/job-status-badge";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { StatCard } from "@/components/ui/stat-card";
import {
  StartTimerButton,
  StopTimerButton,
} from "@/components/time/timer-controls";
import { TimeEntryRow } from "@/components/time/time-entry-row";
import { repo } from "@/lib/data";
import { summariseJob } from "@/lib/domain/billing";
import { todayIn } from "@/lib/domain/dates";
import { calculateTotals, gstApplies } from "@/lib/domain/gst";
import { totalDistance } from "@/lib/domain/mileage";
import { minutesToDays } from "@/lib/domain/time";
import {
  formatDays,
  formatDuration,
  formatKm,
  formatMoney,
} from "@/lib/format";
import { toTimesheetEntries, toTimesheetParts } from "@/lib/pdf/timesheet-data";
import { canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { isEmptyPlan, planSend } from "@/lib/xero/send";
import { xeroStatus } from "@/lib/xero/server";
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

  const [organisation, client, entries, members, timer, trips] =
    await Promise.all([
      repo.organisations.get(orgId),
      repo.clients.get(orgId, job.clientId),
      repo.timeEntries.list(orgId, { jobIds: [job.id] }),
      repo.members.list(orgId),
      repo.timers.get(orgId, member.id),
      repo.mileage.listTrips(orgId, { jobId: job.id }),
    ]);
  const parts = await repo.jobParts.list(orgId, job.id);
  if (!organisation || !client) throw new Error("Job data is incomplete");

  // Xero: only owners and admins can send, once Xero is connected.
  const [xero, exports] = await Promise.all([
    canManage(member) ? xeroStatus(orgId) : null,
    repo.xeroExports.listForJob(orgId, job.id),
  ]);
  const canSendToXero = Boolean(xero?.configured && xero.connection);
  const sentToXero = new Set(exports.map((e) => e.timeEntryId));

  // Your timer, if it's running on a different job.
  const otherTimer = timer && timer.jobId !== job.id ? timer : null;
  const otherJob = otherTimer && (await repo.jobs.get(orgId, otherTimer.jobId));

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
            {timer?.jobId === job.id && (
              <StopTimerButton
                timer={{
                  startedAt: timer.startedAt,
                  description: timer.description,
                  jobName: job.name,
                }}
              />
            )}
            {job.status !== "completed" && !client.archived && (
              <>
                {timer?.jobId !== job.id && (
                  <StartTimerButton
                    jobId={job.id}
                    jobName={job.name}
                    running={
                      otherTimer && {
                        startedAt: otherTimer.startedAt,
                        description: otherTimer.description,
                        jobName: otherJob?.name ?? "Unknown job",
                      }
                    }
                  />
                )}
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
              action={
                (entries.length > 0 || parts.length > 0 || canSendToXero) && (
                  <div className="flex shrink-0 flex-wrap justify-end gap-2">
                    {canSendToXero && (
                      <SendToXeroButton
                        jobId={job.id}
                        nothingToSend={isEmptyPlan(
                          planSend(job, entries, exports),
                        )}
                      />
                    )}
                    {(entries.length > 0 || parts.length > 0) && (
                      <ExportJobPdfButton
                        timesheet={{
                          organisationName: organisation.name,
                          clientName: client.name,
                          jobName: job.name,
                          exportedOn: todayIn(organisation.timezone),
                          entries: toTimesheetEntries(entries, memberName),
                          parts: toTimesheetParts(parts),
                          currency: client.currency,
                          pricesExclGst: organisation.gstRegistered,
                        }}
                      />
                    )}
                  </div>
                )
              }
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
                    inXero={sentToXero.has(entry.id)}
                  />
                ))}
              </ul>
            )}
          </Card>

          <JobParts
            jobId={job.id}
            parts={parts}
            currency={client.currency}
            gstRegistered={organisation.gstRegistered}
          />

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
                {trips.length > 0 && (
                  <Detail label="Mileage">
                    <Link href="/mileage" className="hover:underline">
                      {formatKm(totalDistance(trips))} over {trips.length}{" "}
                      {trips.length === 1 ? "trip" : "trips"}
                    </Link>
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
