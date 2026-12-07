import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { excludingGst, partFigures, totalParts } from "@/lib/domain/parts";
import { formatMoney, formatPercentBps } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { CurrencyCode, JobPart } from "@/types/domain";

/** The Parts card on a job's page: each part's profit, and the totals. */
export function JobParts({
  jobId,
  parts,
  currency,
  gstRegistered,
}: {
  jobId: string;
  parts: JobPart[];
  currency: CurrencyCode;
  gstRegistered: boolean;
}) {
  const money = (cents: number) => formatMoney(cents, currency);
  const margin = (bps: number | null) =>
    bps === null ? "—" : formatPercentBps(bps);
  const totals = totalParts(parts);

  return (
    <Card>
      <CardHeader
        title="Parts"
        description={
          parts.length === 0
            ? "Parts and materials used on this job"
            : `${parts.length} ${parts.length === 1 ? "part" : "parts"}${gstRegistered ? " · excl. GST" : ""}`
        }
        action={
          <ButtonLink
            href={`/jobs/${jobId}/parts/new`}
            variant="secondary"
            size="sm"
          >
            <Plus className="size-4" aria-hidden />
            Add part
          </ButtonLink>
        }
      />
      {parts.length === 0 ? (
        <CardContent className="text-sm text-muted">
          No parts added.
        </CardContent>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {parts.map((part) => {
              const f = partFigures(part);
              return (
                <li key={part.id}>
                  <Link
                    href={`/jobs/${jobId}/parts/${part.id}/edit`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {part.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted tabular-nums">
                        {part.quantity} × sell{" "}
                        {money(
                          excludingGst(
                            part.sellCents,
                            part.sellIncludesGst,
                            part.gstRateBps,
                          ),
                        )}{" "}
                        · cost{" "}
                        {money(
                          excludingGst(
                            part.costCents,
                            part.costIncludesGst,
                            part.gstRateBps,
                          ),
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          f.profitCents < 0 && "text-danger",
                        )}
                      >
                        {money(f.profitCents)}
                      </p>
                      <p className="text-xs text-muted">
                        {margin(f.marginBps)} margin
                      </p>
                    </div>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
          <CardContent className="border-t border-border">
            <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-4">
              <Total label="Cost" value={money(totals.costCents)} />
              <Total label="Sell" value={money(totals.sellCents)} />
              <Total
                label="Profit"
                value={money(totals.profitCents)}
                danger={totals.profitCents < 0}
              />
              <Total
                label="Margin"
                value={margin(totals.marginBps)}
                danger={totals.profitCents < 0}
              />
            </dl>
          </CardContent>
        </>
      )}
    </Card>
  );
}

function Total({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className={cn("text-base font-semibold", danger && "text-danger")}>
        {value}
      </dd>
    </div>
  );
}
