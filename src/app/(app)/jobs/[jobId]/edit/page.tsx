import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobForm } from "@/components/jobs/job-form";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import type { JobId } from "@/types/domain";
import { updateJob } from "../../actions";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({
  params,
}: PageProps<"/jobs/[jobId]/edit">) {
  const { jobId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const job = await repo.jobs.get(orgId, jobId as JobId);
  if (!job) notFound();

  const [organisation, clients, entries] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.timeEntries.list(orgId, { jobIds: [job.id] }),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // Active clients, plus this job's own client even if it's archived.
  const choices = clients.filter((c) => !c.archived || c.id === job.clientId);

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={`/jobs/${job.id}`}>{job.name}</BackLink>
      <PageHeader title="Edit job" />
      <JobForm
        action={updateJob.bind(null, job.id)}
        job={job}
        clients={choices}
        hasEntries={entries.length > 0}
        orgDefaults={{
          hourlyRateCents: organisation.defaultHourlyRateCents,
          dayRateCents: organisation.defaultDayRateCents,
          hoursPerDay: organisation.hoursPerDay,
        }}
        submitLabel="Save changes"
        cancelHref={`/jobs/${job.id}`}
      />
    </div>
  );
}
