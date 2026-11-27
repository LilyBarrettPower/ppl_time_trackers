import { Plus, Receipt as ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { repo } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { ReceiptStatus } from "@/types/domain";

export const metadata = { title: "Receipts" };

const TABS = [
  { value: "to_process", label: "To process", href: "/receipts" },
  {
    value: "processed",
    label: "Processed",
    href: "/receipts?status=processed",
  },
  { value: "all", label: "All", href: "/receipts?status=all" },
] as const;

export default async function ReceiptsPage({
  searchParams,
}: PageProps<"/receipts">) {
  const query = await searchParams;
  // URL values are untrusted: only accept ones we recognise.
  const tab = TABS.find((t) => t.value === query.status) ?? TABS[0];
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [receipts, jobs] = await Promise.all([
    repo.receipts.list(orgId, {
      status: tab.value === "all" ? undefined : (tab.value as ReceiptStatus),
    }),
    repo.jobs.list(orgId),
  ]);
  const urls = await repo.receiptFiles.urls(receipts.map((r) => r.thumbPath));
  const jobName = new Map<string, string>(jobs.map((j) => [j.id, j.name]));

  return (
    <>
      <PageHeader
        title="Receipts"
        description="Photos of receipts, kept until you've processed them."
        actions={
          <ButtonLink href="/receipts/new">
            <Plus className="size-4" aria-hidden />
            Add receipt
          </ButtonLink>
        }
      />

      <div className="mb-4">
        <FilterTabs
          label="Show"
          tabs={TABS.map((t) => ({
            href: t.href,
            label: t.label,
            active: t.value === tab.value,
          }))}
        />
      </div>

      {receipts.length === 0 ? (
        <EmptyState
          icon={<ReceiptIcon />}
          title={
            tab.value === "to_process"
              ? "Nothing to process"
              : "No receipts here yet"
          }
          description="Take a photo of a receipt to keep it until you process it."
          action={<ButtonLink href="/receipts/new">Add receipt</ButtonLink>}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {receipts.map((receipt) => {
            const thumb = urls.get(receipt.thumbPath);
            const job = receipt.jobId ? jobName.get(receipt.jobId) : undefined;
            return (
              <li key={receipt.id}>
                <Link href={`/receipts/${receipt.id}`} className="group block">
                  <Card className="overflow-hidden transition-shadow group-hover:shadow-md">
                    <div className="aspect-[3/4] bg-subtle">
                      {thumb && (
                        // A short-lived Storage link, so next/image doesn't apply.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      )}
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="truncate text-sm font-medium">
                        {receipt.note || (
                          <span className="font-normal text-muted italic">
                            No note
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {formatDate(receipt.date)}
                        {job && ` · ${job}`}
                      </p>
                      {tab.value === "all" && (
                        <Badge
                          tone={
                            receipt.status === "processed"
                              ? "success"
                              : "warning"
                          }
                        >
                          {receipt.status === "processed"
                            ? "Processed"
                            : "To process"}
                        </Badge>
                      )}
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
