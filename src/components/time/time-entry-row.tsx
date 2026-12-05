import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { Avatar } from "@/components/layout/avatar";
import { Badge } from "@/components/ui/badge";
import { calculateEntryAmount } from "@/lib/domain/billing";
import { formatDate, formatDuration, formatMoney } from "@/lib/format";
import type { CurrencyCode, TimeEntry } from "@/types/domain";

/**
 * One time entry in a list: description, context, who/when, duration and
 * amount. Used on the dashboard, job pages and the time log. Pass `href`
 * to make the whole row a link (e.g. to edit the entry).
 */
export function TimeEntryRow({
  entry,
  context,
  memberName,
  currency = "NZD",
  showDate = true,
  href,
  inXero = false,
}: {
  entry: TimeEntry;
  /** Extra line under the description, e.g. "Job · Client". */
  context?: string;
  memberName: string;
  currency?: CurrencyCode;
  /** Hide the date when rows are already grouped under a date heading. */
  showDate?: boolean;
  href?: string;
  /** Already on a Xero invoice. */
  inXero?: boolean;
}) {
  const content = (
    <>
      <Avatar name={memberName} className="hidden sm:inline-flex" />
      <div className="min-w-0 flex-1">
        {/* Descriptions are optional, so show a quiet placeholder. */}
        <p className="truncate text-sm font-medium">
          {entry.description || (
            <span className="font-normal text-muted italic">
              No description
            </span>
          )}
        </p>
        {context && <p className="truncate text-sm text-muted">{context}</p>}
        <p className="mt-0.5 text-xs text-muted">
          {[
            showDate && formatDate(entry.date),
            memberName,
            entry.startTime &&
              entry.endTime &&
              `${entry.startTime}–${entry.endTime}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          {inXero && (
            <Badge tone="success" className="ml-2 align-middle">
              In Xero
            </Badge>
          )}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-medium tabular-nums">
          {formatDuration(entry.durationMinutes)}
        </p>
        <div className="mt-1">
          {!entry.billable ? (
            <Badge>Non-billable</Badge>
          ) : entry.billingType === "fixed" ? (
            <BillingTypeBadge type="fixed" />
          ) : (
            <span className="text-sm text-muted tabular-nums">
              {formatMoney(calculateEntryAmount(entry), currency)}
            </span>
          )}
        </div>
      </div>
    </>
  );

  return (
    <li>
      {href ? (
        <Link
          href={href}
          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle sm:px-5"
        >
          {content}
          <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
          {content}
        </div>
      )}
    </li>
  );
}
