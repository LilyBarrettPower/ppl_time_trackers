import { resolveRate, type RateSource } from "@/lib/domain/billing";
import { formatMoney, formatRate } from "@/lib/format";
import type { Client, Job, Organisation } from "@/types/domain";

const SOURCE_LABEL: Partial<Record<RateSource, string>> = {
  client: "client rate",
  organisation: "business default",
};

/**
 * The rate a job bills at, and where it comes from:
 *   "$160.00/hr"   "$140.00/hr · client rate"   "$12,000.00 fixed"
 */
export function JobRate({
  job,
  client,
  organisation,
}: {
  job: Pick<
    Job,
    "billingType" | "hourlyRateCents" | "dayRateCents" | "fixedPriceCents"
  >;
  client: Pick<
    Client,
    "defaultHourlyRateCents" | "defaultDayRateCents" | "currency"
  >;
  organisation: Pick<
    Organisation,
    "defaultHourlyRateCents" | "defaultDayRateCents" | "hoursPerDay"
  >;
}) {
  if (job.billingType === "fixed") {
    return <>{formatMoney(job.fixedPriceCents ?? 0, client.currency)} fixed</>;
  }

  const { rateCents, source } = resolveRate({ job, client, organisation });
  if (rateCents === null) {
    return <span className="text-warning">No rate set</span>;
  }

  const sourceLabel = SOURCE_LABEL[source];
  return (
    <>
      {formatRate(rateCents, job.billingType, client.currency)}
      {sourceLabel && <span className="text-muted"> · {sourceLabel}</span>}
    </>
  );
}
