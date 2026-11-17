import {
  ChartColumn,
  Clock,
  DollarSign,
  Download,
  Receipt,
  Timer,
} from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { Input } from "@/components/ui/form";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { SelectFilter } from "@/components/ui/select-filter";
import { StatCard } from "@/components/ui/stat-card";
import { Table, Td, Th } from "@/components/ui/table";
import { DATE_RANGES } from "@/lib/domain/dates";
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
} from "@/lib/format";
import { loadReport, reportQuery } from "@/lib/reports/load-report";
import { getCurrentMember } from "@/lib/session/current-member";

export const metadata = { title: "Reports" };

function percent(part: number, whole: number) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

export default async function ReportsPage({
  searchParams,
}: PageProps<"/reports">) {
  const params = await searchParams;
  const member = await getCurrentMember();
  const { organisation, members, clients, report, range, filters } =
    await loadReport(member, params);

  const member_ = filters.memberId ?? "";
  const client_ = filters.clientId ?? "";
  // Filters to carry along when another filter changes (plain strings only).
  const keepFilters: Record<string, string> = {};
  if (member_) keepFilters.member = member_;
  if (client_) keepFilters.client = client_;
  const query = reportQuery({
    range: range.preset,
    from: range.preset === "custom" ? range.from : null,
    to: range.preset === "custom" ? range.to : null,
    member: member_,
    client: client_,
  });
  const keepRange: Record<string, string> =
    range.preset === "custom"
      ? { from: range.from!, to: range.to! }
      : range.preset === "month"
        ? {}
        : { range: range.preset };

  const primary = report.byCurrency.find(
    (t) => t.currency === organisation.currency,
  );
  const multiCurrency = report.byCurrency.length > 1;
  const rangeLabel =
    range.from && range.to
      ? `${formatDate(range.from)} to ${formatDate(range.to)}`
      : "All time";

  return (
    <>
      <PageHeader
        title="Reports"
        description={rangeLabel}
        actions={
          // A plain <a download>: it fetches a file from a Route Handler,
          // so client-side navigation (Link) would be the wrong tool.
          <a
            href={`/reports/export${query}`}
            download
            className={buttonStyles({ variant: "secondary" })}
          >
            <Download className="size-4" aria-hidden />
            Download CSV
          </a>
        }
      />

      {/* ─── Filters ─── */}
      <div className="mb-6 space-y-3">
        <FilterTabs
          label="Date range"
          tabs={DATE_RANGES.map((r) => ({
            href: `/reports${reportQuery({ range: r.value, member: member_, client: client_ })}`,
            label: r.label,
            active: range.preset === r.value,
          }))}
        />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <Form action="/reports" className="flex flex-wrap items-end gap-2">
            {Object.entries(keepFilters).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <label className="text-sm">
              <span className="mb-1 block text-muted">From</span>
              <Input
                type="date"
                name="from"
                defaultValue={range.from ?? ""}
                required
                className="w-40"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-muted">To</span>
              <Input
                type="date"
                name="to"
                defaultValue={range.to ?? ""}
                required
                className="w-40"
              />
            </label>
            <Button
              type="submit"
              variant={range.preset === "custom" ? "primary" : "secondary"}
            >
              Apply dates
            </Button>
          </Form>
          <div className="flex flex-col gap-2 sm:flex-row">
            <SelectFilter
              action="/reports"
              name="member"
              label="Filter by team member"
              selected={member_}
              keep={client_ ? { ...keepRange, client: client_ } : keepRange}
              options={[
                { value: "", label: "Everyone" },
                ...members.map((m) => ({ value: m.id, label: m.name })),
              ]}
            />
            <SelectFilter
              action="/reports"
              name="client"
              label="Filter by client"
              selected={client_}
              keep={member_ ? { ...keepRange, member: member_ } : keepRange}
              options={[
                { value: "", label: "All clients" },
                ...clients.map((c) => ({
                  value: c.id,
                  label: c.archived ? `${c.name} (archived)` : c.name,
                })),
              ]}
            />
          </div>
        </div>
      </div>

      {report.totalMinutes === 0 ? (
        <EmptyState
          icon={<ChartColumn />}
          title="No time logged in this period"
          description="Try a different date range or filter."
        />
      ) : (
        <div className="space-y-6">
          {/* ─── Headline numbers ─── */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              label="Time logged"
              value={formatDuration(report.totalMinutes)}
              icon={<Clock />}
            />
            <StatCard
              label="Billable time"
              value={formatDuration(report.billableMinutes)}
              detail={`${percent(report.billableMinutes, report.totalMinutes)} of time logged`}
              icon={<Timer />}
            />
            <StatCard
              label="Billable (excl. GST)"
              value={formatMoney(
                primary?.subtotalCents ?? 0,
                organisation.currency,
              )}
              detail={`+ ${formatMoney(primary?.gstCents ?? 0, organisation.currency)} GST`}
              icon={<DollarSign />}
            />
            <StatCard
              label="Total (incl. GST)"
              value={formatMoney(
                primary?.totalCents ?? 0,
                organisation.currency,
              )}
              detail={
                multiCurrency
                  ? `${organisation.currency} only; see below`
                  : "Hourly & day-rate work"
              }
              icon={<Receipt />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* ─── By client ─── */}
            <Card className="lg:col-span-2">
              <CardHeader
                title="By client"
                description="Hourly and day-rate work in this period"
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Client</Th>
                    <Th numeric>Hours</Th>
                    <Th numeric>Excl. GST</Th>
                    <Th numeric>GST</Th>
                    <Th numeric>Incl. GST</Th>
                  </tr>
                </thead>
                <tbody>
                  {report.clients.map((row) => (
                    <tr key={row.client.id}>
                      <Td>
                        <Link
                          href={`/clients/${row.client.id}`}
                          className="font-medium hover:underline"
                        >
                          {row.client.name}
                        </Link>
                        {row.totals.gstRateBps === 0 && (
                          <Badge className="ml-2">No GST</Badge>
                        )}
                      </Td>
                      <Td numeric>{formatHours(row.minutes)}</Td>
                      <Td numeric>
                        {formatMoney(
                          row.totals.subtotalCents,
                          row.client.currency,
                        )}
                      </Td>
                      <Td numeric>
                        {formatMoney(row.totals.gstCents, row.client.currency)}
                      </Td>
                      <Td numeric>
                        {formatMoney(
                          row.totals.totalCents,
                          row.client.currency,
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-semibold">
                  {report.byCurrency.map((t) => (
                    <tr key={t.currency}>
                      <Td className="border-b-0">
                        Total{multiCurrency && ` (${t.currency})`}
                      </Td>
                      <Td numeric className="border-b-0" />
                      <Td numeric className="border-b-0">
                        {formatMoney(t.subtotalCents, t.currency)}
                      </Td>
                      <Td numeric className="border-b-0">
                        {formatMoney(t.gstCents, t.currency)}
                      </Td>
                      <Td numeric className="border-b-0">
                        {formatMoney(t.totalCents, t.currency)}
                      </Td>
                    </tr>
                  ))}
                </tfoot>
              </Table>
            </Card>

            {/* ─── Totals per currency ─── */}
            <Card>
              <CardHeader
                title="Totals"
                description={
                  multiCurrency
                    ? "Each currency is totalled separately"
                    : "Hourly & day-rate work"
                }
              />
              <CardContent className="space-y-6">
                {report.byCurrency.map((t) => (
                  <div key={t.currency}>
                    {multiCurrency && (
                      <p className="mb-2 text-sm font-medium">{t.currency}</p>
                    )}
                    <GstTotalsTable totals={t} currency={t.currency} />
                  </div>
                ))}
                <p className="text-xs text-muted">
                  GST is calculated per client (zero-rated clients pay none),
                  then added up.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* ─── By team member ─── */}
          <Card>
            <CardHeader title="By team member" />
            <Table>
              <thead>
                <tr>
                  <Th>Team member</Th>
                  <Th numeric>Hours</Th>
                  <Th numeric>Billable hours</Th>
                  <Th numeric>Billable %</Th>
                  <Th numeric>Excl. GST</Th>
                </tr>
              </thead>
              <tbody>
                {report.members.map((row) => (
                  <tr key={row.member.id}>
                    <Td className="font-medium">{row.member.name}</Td>
                    <Td numeric>{formatHours(row.minutes)}</Td>
                    <Td numeric>{formatHours(row.billableMinutes)}</Td>
                    <Td numeric>{percent(row.billableMinutes, row.minutes)}</Td>
                    <Td numeric>
                      {row.amounts
                        .map((a) => formatMoney(a.cents, a.currency))
                        .join(" + ")}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {/* ─── By job ─── */}
          <Card>
            <CardHeader title="By job" />
            <Table>
              <thead>
                <tr>
                  <Th>Job</Th>
                  <Th>Client</Th>
                  <Th>Type</Th>
                  <Th numeric>Hours</Th>
                  <Th numeric>Excl. GST</Th>
                </tr>
              </thead>
              <tbody>
                {report.jobs.map((row) => (
                  <tr key={row.job.id}>
                    <Td>
                      <Link
                        href={`/jobs/${row.job.id}`}
                        className="font-medium hover:underline"
                      >
                        {row.job.name}
                      </Link>
                    </Td>
                    <Td className="text-muted">{row.client.name}</Td>
                    <Td>
                      <BillingTypeBadge type={row.job.billingType} />
                    </Td>
                    <Td numeric>{formatHours(row.minutes)}</Td>
                    <Td numeric>
                      {row.job.billingType === "fixed" ? (
                        <span className="text-muted">See below</span>
                      ) : (
                        formatMoney(row.amountCents, row.client.currency)
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {/* ─── Fixed-price jobs ─── */}
          {report.fixedJobs.length > 0 && (
            <Card>
              <CardHeader
                title="Fixed-price jobs"
                description="Not included in the totals above: a fixed price isn't earned per period."
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Job</Th>
                    <Th>Client</Th>
                    <Th numeric>Price (excl. GST)</Th>
                    <Th numeric>Hours this period</Th>
                    <Th numeric>Hours to date</Th>
                    <Th numeric>Effective rate</Th>
                  </tr>
                </thead>
                <tbody>
                  {report.fixedJobs.map((row) => (
                    <tr key={row.job.id}>
                      <Td>
                        <Link
                          href={`/jobs/${row.job.id}`}
                          className="font-medium hover:underline"
                        >
                          {row.job.name}
                        </Link>
                      </Td>
                      <Td className="text-muted">{row.client.name}</Td>
                      <Td numeric>
                        {formatMoney(row.priceCents, row.client.currency)}
                      </Td>
                      <Td numeric>{formatHours(row.minutesInPeriod)}</Td>
                      <Td numeric>{formatHours(row.minutesToDate)}</Td>
                      <Td numeric>
                        {row.effectiveRateCents === null
                          ? "—"
                          : `${formatMoney(row.effectiveRateCents, row.client.currency)}/hr`}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
