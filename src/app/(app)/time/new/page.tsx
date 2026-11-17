import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { buildJobOptions } from "@/components/time/job-options";
import { TimeEntryForm } from "@/components/time/time-entry-form";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import { createTimeEntry } from "../actions";

export const metadata = { title: "Log time" };

export default async function NewTimeEntryPage({
  searchParams,
}: PageProps<"/time/new">) {
  // ?job=… pre-selects a job (e.g. from a job's page).
  const { job } = await searchParams;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, jobs, clients, members] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.members.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  const options = buildJobOptions(jobs, clients, organisation);
  const preselected = options.find((o) => o.id === job);
  // Coming from a job page? Go back there afterwards.
  const returnTo = preselected ? `/jobs/${preselected.id}` : "/time";

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={returnTo}>{preselected?.name ?? "Time"}</BackLink>
      <PageHeader title="Log time" />
      {options.length === 0 ? (
        <EmptyState
          title="No jobs to log time against"
          description="Create a job first."
          action={<ButtonLink href="/jobs/new">New job</ButtonLink>}
        />
      ) : (
        <TimeEntryForm
          action={createTimeEntry}
          jobs={options}
          members={members.filter((m) => m.active)}
          defaultMemberId={member.id}
          defaultJobId={preselected?.id}
          today={todayIn(organisation.timezone)}
          hoursPerDay={organisation.hoursPerDay}
          returnTo={returnTo}
          submitLabel="Save entry"
          cancelHref={returnTo}
        />
      )}
    </div>
  );
}
