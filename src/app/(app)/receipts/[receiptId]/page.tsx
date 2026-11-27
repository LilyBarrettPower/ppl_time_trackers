import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import {
  DeleteReceiptButton,
  ReceiptDetailsForm,
  ReceiptStatusButton,
} from "@/components/receipts/receipt-controls";
import { buildJobOptions } from "@/components/time/job-options";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { repo } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { ReceiptId } from "@/types/domain";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({
  params,
}: PageProps<"/receipts/[receiptId]">) {
  const { receiptId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const receipt = await repo.receipts.get(orgId, receiptId as ReceiptId);
  if (!receipt) notFound();

  const [organisation, jobs, clients, members, urls] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.members.list(orgId),
    repo.receiptFiles.urls([receipt.imagePath]),
  ]);
  if (!organisation) throw new Error("Organisation not found");
  const imageUrl = urls.get(receipt.imagePath);
  const addedBy = members.find((m) => m.id === receipt.memberId)?.name;
  // Keep the receipt's own job available even if it's since been completed.
  const include = receipt.jobId ? [receipt.jobId] : [];
  const processed = receipt.status === "processed";

  return (
    <div className="mx-auto max-w-4xl">
      <BackLink href="/receipts">Receipts</BackLink>
      <PageHeader
        title={receipt.note || "Receipt"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {formatDate(receipt.date)}
            {addedBy && <span>· Added by {addedBy}</span>}
            <Badge tone={processed ? "success" : "warning"}>
              {processed ? "Processed" : "To process"}
            </Badge>
          </span>
        }
        actions={<DeleteReceiptButton receiptId={receipt.id} />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          {imageUrl ? (
            <a href={imageUrl} target="_blank" rel="noreferrer">
              {/* A short-lived Storage link, so next/image doesn't apply. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Receipt photo"
                className="max-h-[70vh] w-full bg-subtle object-contain"
              />
              <span className="block px-4 py-2 text-center text-sm text-accent">
                Open full size
              </span>
            </a>
          ) : (
            <CardContent className="text-sm text-muted">
              The photo couldn&apos;t be loaded.
            </CardContent>
          )}
        </Card>

        <div className="space-y-6">
          <ReceiptStatusButton receipt={receipt} />
          <Card>
            <CardContent>
              <ReceiptDetailsForm
                receipt={receipt}
                jobs={buildJobOptions(jobs, clients, organisation, include)}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
