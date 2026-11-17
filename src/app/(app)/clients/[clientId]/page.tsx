import {
  Archive,
  ArchiveRestore,
  Briefcase,
  ChevronRight,
  Pencil,
  Plus,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BillingTypeBadge } from "@/components/jobs/billing-type-badge";
import { JobStatusBadge } from "@/components/jobs/job-status-badge";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GstTotalsTable } from "@/components/ui/gst-totals";
import { repo } from "@/lib/data";
import { summariseClient } from "@/lib/domain/reporting";
import { formatDuration, formatMoney, formatRate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { Cents, Client, ClientId } from "@/types/domain";
import { setClientArchived } from "../actions";

/** Loads the client, or shows the 404 page if it isn't in this organisation. */
async function loadClient(clientId: string): Promise<Client> {
  const member = await getCurrentMember();
  const client = await repo.clients.get(
    member.organisationId,
    clientId as ClientId,
  );
  if (!client) notFound();
  return client;
}

/** The browser tab shows the client's name. */
export async function generateMetadata({
  params,
}: PageProps<"/clients/[clientId]">): Promise<Metadata> {
  const { clientId } = await params;
  const member = await getCurrentMember();
  const client = await repo.clients.get(
    member.organisationId,
    clientId as ClientId,
  );
  return { title: client?.name ?? "Client not found" };
}

export default async function ClientPage({
  params,
}: PageProps<"/clients/[clientId]">) {
  const { clientId } = await params;
  const client = await loadClient(clientId);
  const orgId = client.organisationId;

  const [organisation, jobs] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId, { clientId: client.id }),
  ]);
  if (!organisation) throw new Error("Organisation not found");
  // This query depends on the jobs, so it has to wait for them.
  const entries = await repo.timeEntries.list(orgId, {
    jobIds: jobs.map((j) => j.id),
  });

  const summary = summariseClient(organisation, client, jobs, entries);
  const money = (cents: Cents) => formatMoney(cents, client.currency);

  /** Show a rate, or which default it falls back to. */
  const rate = (
    own: Cents | null,
    orgDefault: Cents | null,
    unit: "hourly" | "day",
  ) =>
    own !== null ? (
      formatRate(own, unit, client.currency)
    ) : (
      <span className="text-muted">
        {orgDefault !== null
          ? `${formatRate(orgDefault, unit)} (business default)`
          : "Not set"}
      </span>
    );

  return (
    <>
      <BackLink href="/clients">Clients</BackLink>
      <PageHeader
        title={client.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {client.archived && <Badge tone="warning">Archived</Badge>}
            {!client.gstApplies && <Badge>No GST (zero-rated)</Badge>}
            <Badge tone="accent">{client.currency}</Badge>
          </span>
        }
        actions={
          <>
            <ButtonLink href={`/clients/${client.id}/edit`} variant="secondary">
              <Pencil className="size-4" aria-hidden />
              Edit
            </ButtonLink>
            {/* A tiny form: works even before JavaScript has loaded. */}
            <form action={setClientArchived}>
              <input type="hidden" name="clientId" value={client.id} />
              <input
                type="hidden"
                name="archived"
                value={String(!client.archived)}
              />
              <Button type="submit" variant="secondary">
                {client.archived ? (
                  <>
                    <ArchiveRestore className="size-4" aria-hidden /> Restore
                  </>
                ) : (
                  <>
                    <Archive className="size-4" aria-hidden /> Archive
                  </>
                )}
              </Button>
            </form>
          </>
        }
      />

      {client.archived && (
        <p className="mb-6 rounded-lg border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning">
          This client is archived. It&apos;s hidden from lists and pickers, but
          its jobs and time are kept.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Jobs"
              description={`${summary.jobCount} total · ${summary.activeJobCount} active`}
              action={
                // Archived clients can't take new jobs.
                !client.archived && (
                  <ButtonLink
                    href={`/jobs/new?client=${client.id}`}
                    variant="secondary"
                    size="sm"
                  >
                    <Plus className="size-4" aria-hidden />
                    New job
                  </ButtonLink>
                )
              }
            />
            {jobs.length === 0 ? (
              <CardContent className="flex items-center gap-3 text-sm text-muted">
                <Briefcase className="size-4" aria-hidden />
                No jobs yet.
              </CardContent>
            ) : (
              <ul className="divide-y divide-border">
                {jobs.map((job) => {
                  const js = summary.jobs.get(job.id)!;
                  return (
                    <li key={job.id}>
                      <Link
                        href={`/jobs/${job.id}`}
                        className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-subtle sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {job.name}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <BillingTypeBadge type={job.billingType} />
                            <JobStatusBadge status={job.status} />
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-medium tabular-nums">
                            {money(js.amountCents)}
                          </p>
                          <p className="text-xs text-muted tabular-nums">
                            {formatDuration(js.totalMinutes)} logged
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
            )}
          </Card>

          {client.notes && (
            <Card>
              <CardHeader title="Notes" />
              <CardContent>
                <p className="text-sm whitespace-pre-line">{client.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Billing summary"
              description="All jobs, all time"
            />
            <CardContent className="space-y-4">
              <GstTotalsTable
                totals={summary.totals}
                currency={client.currency}
              />
              <p className="text-sm text-muted">
                {formatDuration(summary.totalMinutes)} logged in total
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Details" />
            <CardContent>
              <dl className="space-y-3 text-sm">
                <Detail label="Contact">{client.contactName}</Detail>
                <Detail label="Email">
                  {client.email && (
                    <a
                      href={`mailto:${client.email}`}
                      className="text-accent hover:underline"
                    >
                      {client.email}
                    </a>
                  )}
                </Detail>
                <Detail label="Phone">
                  {client.phone && (
                    <a
                      href={`tel:${client.phone}`}
                      className="text-accent hover:underline"
                    >
                      {client.phone}
                    </a>
                  )}
                </Detail>
                <Detail label="Address">
                  {client.address && (
                    <span className="whitespace-pre-line">
                      {client.address}
                    </span>
                  )}
                </Detail>
                <Detail label="Hourly rate">
                  {rate(
                    client.defaultHourlyRateCents,
                    organisation.defaultHourlyRateCents,
                    "hourly",
                  )}
                </Detail>
                <Detail label="Day rate">
                  {rate(
                    client.defaultDayRateCents,
                    organisation.defaultDayRateCents,
                    "day",
                  )}
                </Detail>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5">
        {children || <span className="text-muted">—</span>}
      </dd>
    </div>
  );
}
