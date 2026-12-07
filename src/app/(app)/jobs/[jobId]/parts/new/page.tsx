import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { PartForm } from "@/components/jobs/part-form";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import type { JobId } from "@/types/domain";
import { createPart } from "../actions";

export const metadata = { title: "Add part" };

export default async function NewPartPage({
  params,
}: PageProps<"/jobs/[jobId]/parts/new">) {
  const { jobId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const job = await repo.jobs.get(orgId, jobId as JobId);
  if (!job) notFound();
  const [organisation, client] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.get(orgId, job.clientId),
  ]);
  if (!organisation || !client) throw new Error("Job data is incomplete");

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/jobs/${job.id}`}>{job.name}</BackLink>
      <PageHeader title="Add part" />
      <PartForm
        action={createPart.bind(null, job.id)}
        gstRateBps={organisation.gstRegistered ? organisation.gstRateBps : 0}
        currency={client.currency}
        cancelHref={`/jobs/${job.id}`}
        submitLabel="Add part"
      />
    </div>
  );
}
