import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { DeleteEntryButton } from "@/components/time/delete-entry-button";
import { buildJobOptions } from "@/components/time/job-options";
import { TimeEntryForm } from "@/components/time/time-entry-form";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import type { TimeEntryId } from "@/types/domain";
import { updateTimeEntry } from "../../actions";

export const metadata: Metadata = { title: "Edit time" };

export default async function EditTimeEntryPage({
  params,
}: PageProps<"/time/[entryId]/edit">) {
  const { entryId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const entry = await repo.timeEntries.get(orgId, entryId as TimeEntryId);
  if (!entry) notFound();

  const [organisation, jobs, clients, members] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.members.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // Keep the entry's own job (and member) available even if completed/inactive.
  const options = buildJobOptions(jobs, clients, organisation, [entry.jobId]);
  const memberChoices = members.filter(
    (m) => m.active || m.id === entry.memberId,
  );

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/time">Time</BackLink>
      <PageHeader
        title="Edit time"
        actions={<DeleteEntryButton entryId={entry.id} returnTo="/time" />}
      />
      <TimeEntryForm
        action={updateTimeEntry.bind(null, entry.id)}
        entry={entry}
        jobs={options}
        members={memberChoices}
        defaultMemberId={member.id}
        today={todayIn(organisation.timezone)}
        hoursPerDay={organisation.hoursPerDay}
        returnTo="/time"
        submitLabel="Save changes"
        cancelHref="/time"
      />
    </div>
  );
}
