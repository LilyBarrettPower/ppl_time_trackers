import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ReceiptUploadForm } from "@/components/receipts/receipt-upload-form";
import { buildJobOptions } from "@/components/time/job-options";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";

export const metadata = { title: "Add receipt" };

export default async function NewReceiptPage() {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, jobs, clients] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/receipts">Receipts</BackLink>
      <PageHeader title="Add receipt" />
      <ReceiptUploadForm
        jobs={buildJobOptions(jobs, clients, organisation)}
        today={todayIn(organisation.timezone)}
      />
    </div>
  );
}
