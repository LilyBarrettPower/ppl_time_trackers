import { ChevronRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { repo } from "@/lib/data";
import { summariseClient } from "@/lib/domain/reporting";
import { formatMoney, formatRate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { Client } from "@/types/domain";

export const metadata = { title: "Clients" };

function rateSummary(client: Client): string {
  const rates = [
    client.defaultHourlyRateCents !== null &&
      formatRate(client.defaultHourlyRateCents, "hourly", client.currency),
    client.defaultDayRateCents !== null &&
      formatRate(client.defaultDayRateCents, "day", client.currency),
  ].filter(Boolean);
  return rates.length ? rates.join(" · ") : "Business default rates";
}

export default async function ClientsPage({
  searchParams,
}: PageProps<"/clients">) {
  // ?show=archived switches tabs. Using the URL (not component state)
  // means the tab survives a refresh and can be bookmarked or shared.
  const { show } = await searchParams;
  const status = show === "archived" ? "archived" : "active";

  const member = await getCurrentMember();
  const orgId = member.organisationId;

  // Four independent reads, run in parallel rather than one after another.
  const [organisation, clients, jobs, entries] = await Promise.all([
    repo.organisations.get(orgId),
    repo.clients.list(orgId, { status }),
    repo.jobs.list(orgId),
    repo.timeEntries.list(orgId),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  return (
    <>
      <PageHeader
        title="Clients"
        description="The people and businesses you work for."
        actions={
          <ButtonLink href="/clients/new">
            <Plus className="size-4" aria-hidden />
            New client
          </ButtonLink>
        }
      />

      <nav aria-label="Filter clients" className="mb-4 flex gap-1">
        {(["active", "archived"] as const).map((tab) => (
          <Link
            key={tab}
            href={tab === "active" ? "/clients" : "/clients?show=archived"}
            aria-current={status === tab ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium capitalize",
              status === tab
                ? "bg-surface text-foreground shadow-sm ring-1 ring-border"
                : "text-muted hover:text-foreground",
            )}
          >
            {tab}
          </Link>
        ))}
      </nav>

      {clients.length === 0 ? (
        status === "active" ? (
          <EmptyState
            icon={<Users />}
            title="No clients yet"
            description="Add your first client to start creating jobs and logging time."
            action={<ButtonLink href="/clients/new">Add client</ButtonLink>}
          />
        ) : (
          <EmptyState
            icon={<Users />}
            title="No archived clients"
            description="Clients you archive will appear here."
          />
        )
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {clients.map((client) => {
              const summary = summariseClient(
                organisation,
                client,
                jobs,
                entries,
              );
              return (
                <li key={client.id}>
                  <Link
                    href={`/clients/${client.id}`}
                    className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-subtle sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium">
                          {client.name}
                        </span>
                        {!client.gstApplies && <Badge>No GST</Badge>}
                        {client.currency !== organisation.currency && (
                          <Badge tone="accent">{client.currency}</Badge>
                        )}
                      </div>
                      <p className="truncate text-sm text-muted">
                        {[client.contactName, client.email]
                          .filter(Boolean)
                          .join(" · ") || "No contact details"}
                      </p>
                      <p className="mt-0.5 hidden text-xs text-muted sm:block">
                        {rateSummary(client)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-medium tabular-nums">
                        {formatMoney(
                          summary.totals.subtotalCents,
                          client.currency,
                        )}
                      </p>
                      <p className="text-xs text-muted">
                        excl. GST · {summary.activeJobCount} active{" "}
                        {summary.activeJobCount === 1 ? "job" : "jobs"}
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
        </Card>
      )}
    </>
  );
}
