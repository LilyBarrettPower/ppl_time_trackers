import { Briefcase, Clock, DollarSign, Plus, Receipt } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { TimeEntryRow } from "@/components/time/time-entry-row";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { StatCard } from "@/components/ui/stat-card";
import { repo } from "@/lib/data";
import { sumTotals } from "@/lib/domain/gst";
import { summariseClient } from "@/lib/domain/reporting";
import { formatDuration, formatMoney } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";

export const metadata = { title: "Dashboard" };

/**
 * PLACEHOLDER dashboard: all-time figures from the sample data.
 * Stage 7 replaces this with date ranges and proper reports.
 *
 * Note: totals are summed across clients assuming one currency (NZD).
 * Stage 7 will group by currency when clients bill in different ones.
 */
export default async function DashboardPage() {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, clients, jobs, timeEntries, members] = await Promise.all(
    [
      repo.organisations.get(orgId),
      // "all": archived clients' past work still counts towards totals.
      repo.clients.list(orgId, { status: "all" }),
      repo.jobs.list(orgId),
      repo.timeEntries.list(orgId),
      repo.members.list(orgId),
    ],
  );
  if (!organisation) throw new Error("Organisation not found");

  // Lookup maps, so we don't search arrays inside loops.
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const memberById = new Map(members.map((m) => [m.id, m]));

  // ─── Totals per client (each with its own GST treatment) ───
  const clientTotals = clients.map((client) => ({
    client,
    totals: summariseClient(organisation, client, jobs, timeEntries).totals,
  }));
  const overall = sumTotals(clientTotals.map((c) => c.totals));
  const firstName = member.name.split(" ")[0];

  // ─── Time ───
  const totalMinutes = timeEntries.reduce((s, e) => s + e.durationMinutes, 0);
  const billableMinutes = timeEntries
    .filter((e) => e.billable)
    .reduce((s, e) => s + e.durationMinutes, 0);

  const activeJobs = jobs.filter((j) => j.status === "active");
  // The repository already returns entries newest first.
  const recentEntries = timeEntries.slice(0, 6);
  const activeClientCount = clients.filter((c) => !c.archived).length;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Kia ora, ${firstName}. Here's where things stand.`}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="warning">Sample data · all time</Badge>
            <ButtonLink href="/time/new">
              <Plus className="size-4" aria-hidden />
              Log time
            </ButtonLink>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Time logged"
          value={formatDuration(totalMinutes)}
          detail={`${formatDuration(billableMinutes)} billable`}
          icon={<Clock />}
        />
        <StatCard
          label="Billable (excl. GST)"
          value={formatMoney(overall.subtotalCents)}
          detail={`+ ${formatMoney(overall.gstCents)} GST`}
          icon={<DollarSign />}
        />
        <StatCard
          label="Total (incl. GST)"
          value={formatMoney(overall.totalCents)}
          detail="Across all clients"
          icon={<Receipt />}
        />
        <StatCard
          label="Active jobs"
          value={activeJobs.length}
          detail={`${activeClientCount} active clients`}
          icon={<Briefcase />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent time"
            description="Latest entries from the team"
          />
          <ul className="divide-y divide-border">
            {recentEntries.map((entry) => {
              const job = jobById.get(entry.jobId)!;
              const client = clientById.get(job.clientId)!;
              return (
                <TimeEntryRow
                  key={entry.id}
                  entry={entry}
                  context={`${job.name} · ${client.name}`}
                  memberName={memberById.get(entry.memberId)?.name ?? "Unknown"}
                  currency={client.currency}
                  href={`/time/${entry.id}/edit`}
                />
              );
            })}
          </ul>
        </Card>

        <Card>
          <CardHeader
            title="Billing summary"
            description="All clients, all time"
          />
          <CardContent>
            <GstTotalsTable totals={overall} />
          </CardContent>
          <ul className="divide-y divide-border border-t border-border">
            {clientTotals.map(({ client, totals }) => (
              <li
                key={client.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{client.name}</span>
                  {totals.gstRateBps === 0 && <Badge>No GST</Badge>}
                </span>
                <span className="tabular-nums">
                  {formatMoney(totals.totalCents)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
