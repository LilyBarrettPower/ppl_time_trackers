import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { PartForm } from "@/components/jobs/part-form";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import type { JobPartId } from "@/types/domain";
import { updatePart } from "../../actions";

export const metadata: Metadata = { title: "Edit part" };

export default async function EditPartPage({
  params,
}: PageProps<"/jobs/[jobId]/parts/[partId]/edit">) {
  const { jobId, partId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const part = await repo.jobParts.get(orgId, partId as JobPartId);
  if (!part || part.jobId !== jobId) notFound();
  const job = await repo.jobs.get(orgId, part.jobId);
  if (!job) notFound();
  const [organisation, client] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.get(orgId, job.clientId),
  ]);
  if (!organisation || !client) throw new Error("Job data is incomplete");

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/jobs/${job.id}`}>{job.name}</BackLink>
      <PageHeader title="Edit part" />
      <PartForm
        action={updatePart.bind(null, part.id)}
        part={part}
        // Show the margin with the rate the prices were entered at.
        gstRateBps={part.gstRateBps}
        currency={client.currency}
        cancelHref={`/jobs/${job.id}`}
        submitLabel="Save changes"
      />
    </div>
  );
}
