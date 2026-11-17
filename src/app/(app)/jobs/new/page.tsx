import { JobForm } from "@/components/jobs/job-form";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import { createJob } from "../actions";

export const metadata = { title: "New job" };

export default async function NewJobPage({
  searchParams,
}: PageProps<"/jobs/new">) {
  // ?client=… pre-selects the client (e.g. from a client's page).
  const { client } = await searchParams;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, clients] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.list(orgId), // active clients only
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // Only pre-select a client that's actually in the list.
  const preselected = clients.find((c) => c.id === client);
  const defaultClientId = preselected?.id;
  const backHref = preselected ? `/clients/${preselected.id}` : "/jobs";

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={backHref}>{preselected?.name ?? "Jobs"}</BackLink>
      <PageHeader title="New job" />
      {clients.length === 0 ? (
        <EmptyState
          title="Add a client first"
          description="Every job belongs to a client."
          action={<ButtonLink href="/clients/new">New client</ButtonLink>}
        />
      ) : (
        <JobForm
          action={createJob}
          clients={clients}
          defaultClientId={defaultClientId}
          orgDefaults={{
            hourlyRateCents: organisation.defaultHourlyRateCents,
            dayRateCents: organisation.defaultDayRateCents,
            hoursPerDay: organisation.hoursPerDay,
          }}
          submitLabel="Create job"
          cancelHref={backHref}
        />
      )}
    </div>
  );
}
