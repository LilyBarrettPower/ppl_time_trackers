import { Briefcase, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { JobBudget } from "@/components/jobs/job-budget";
import { JobRate } from "@/components/jobs/job-rate";
import { JobStatusBadge } from "@/components/jobs/job-status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { SelectFilter } from "@/components/ui/select-filter";
import { repo } from "@/lib/data";
import { summariseJob } from "@/lib/domain/billing";
import { groupBy } from "@/lib/domain/reporting";
import { formatDuration, formatMoney } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import { JOB_STATUSES, type ClientId, type JobStatus } from "@/types/domain";

export const metadata = { title: "Jobs" };

const STATUS_TABS: { value: JobStatus | "all"; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

/** Build a /jobs URL, leaving out default values to keep URLs tidy. */
function jobsHref(status: string, client: string) {
  const params = new URLSearchParams();
  if (status !== "active") params.set("status", status);
  if (client) params.set("client", client);
  const query = params.toString();
  return query ? `/jobs?${query}` : "/jobs";
}

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const query = await searchParams;
  // URL values are untrusted text: only accept ones we recognise.
  const status: JobStatus | "all" =
    query.status === "all" || JOB_STATUSES.includes(query.status as JobStatus)
      ? (query.status as JobStatus | "all")
      : "active";
  const clientFilter = typeof query.client === "string" ? query.client : "";

  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, clients, jobs, entries] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.jobs.list(orgId, {
      status: status === "all" ? undefined : status,
      clientId: (clientFilter || undefined) as ClientId | undefined,
    }),
    repo.timeEntries.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  const clientById = new Map(clients.map((c) => [c.id, c]));
  const entriesByJob = groupBy(entries, (e) => e.jobId);
  const activeClients = clients.filter((c) => !c.archived);

  return (
    <>
      <PageHeader
        title="Jobs"
        description="Work for your clients, with billing type, rates and budgets."
        actions={
          <ButtonLink
            href={
              clientFilter ? `/jobs/new?client=${clientFilter}` : "/jobs/new"
            }
          >
            <Plus className="size-4" aria-hidden />
            New job
          </ButtonLink>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          label="Filter by status"
          tabs={STATUS_TABS.map((tab) => ({
            href: jobsHref(tab.value, clientFilter),
            label: tab.label,
            active: status === tab.value,
          }))}
        />
        <SelectFilter
          action="/jobs"
          name="client"
          label="Filter by client"
          selected={clientFilter}
          keep={status === "active" ? {} : { status }}
          options={[
            { value: "", label: "All clients" },
            ...activeClients.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          icon={<Briefcase />}
          title="No jobs here"
          description={
            status === "active" && !clientFilter
              ? "Create a job to start logging time against it."
              : "No jobs match these filters."
          }
          action={
            activeClients.length > 0 ? (
              <ButtonLink href="/jobs/new">New job</ButtonLink>
            ) : (
              <ButtonLink href="/clients/new">Add a client first</ButtonLink>
            )
          }
        />
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {jobs.map((job) => {
              const client = clientById.get(job.clientId)!;
              const summary = summariseJob(job, entriesByJob.get(job.id) ?? []);
              return (
                <li key={job.id}>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-subtle sm:px-5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-medium">{job.name}</p>
                      <p className="truncate text-sm text-muted">
                        {client.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <BillingTypeBadge type={job.billingType} />
                        {status === "all" && (
                          <JobStatusBadge status={job.status} />
                        )}
                        <span className="text-muted">
                          <JobRate
                            job={job}
                            client={client}
                            organisation={organisation}
                          />
                        </span>
                      </div>
                      {job.budgetCents !== null && (
                        <div className="max-w-sm pt-1">
                          <JobBudget
                            usedCents={summary.amountCents}
                            budgetCents={job.budgetCents}
                            currency={client.currency}
                          />
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-medium tabular-nums">
                        {formatMoney(summary.amountCents, client.currency)}
                      </p>
                      <p className="text-xs text-muted tabular-nums">
                        excl. GST · {formatDuration(summary.totalMinutes)}
                      </p>
                    </div>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
