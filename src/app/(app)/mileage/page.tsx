import { Car, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  OpenTripCard,
  StartTripForm,
} from "@/components/mileage/trip-in-progress";
import { buildJobOptions } from "@/components/time/job-options";
import { repo } from "@/lib/data";
import { totalDistance, tripDistance } from "@/lib/domain/mileage";
import { formatDate, formatDateTime, formatKm } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import type { JobId } from "@/types/domain";

export const metadata = { title: "Mileage" };

export default async function MileagePage() {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, trips, openTrip, jobs, clients] = await Promise.all([
    repo.organisations.get(orgId),
    repo.mileage.listTrips(orgId, { memberId: member.id }),
    repo.mileage.getOpenTrip(orgId, member.id),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  /** "Job · Client", or "No job". */
  const jobLabel = (jobId: JobId | null) => {
    const job = jobId ? jobById.get(jobId) : undefined;
    const client = job && clientById.get(job.clientId);
    return job ? `${job.name}${client ? ` · ${client.name}` : ""}` : "No job";
  };
  // A new trip starts where the furthest one so far finished.
  const lastEnd = trips.length
    ? Math.max(...trips.map((t) => t.endOdometer))
    : undefined;

  return (
    <>
      <PageHeader
        title="Mileage"
        description="Business trips in your work vehicle."
        actions={
          <ButtonLink href="/mileage/new">
            <Plus className="size-4" aria-hidden />
            Log trip
          </ButtonLink>
        }
      />

      <div className="mb-6">
        {openTrip ? (
          <OpenTripCard
            trip={{
              startedAt: openTrip.startedAt,
              startOdometer: openTrip.startOdometer,
              purpose: openTrip.purpose,
              startedLabel: formatDateTime(
                openTrip.startedAt,
                organisation.timezone,
              ),
              jobLabel: jobLabel(openTrip.jobId),
            }}
          />
        ) : (
          <StartTripForm
            jobs={buildJobOptions(jobs, clients, organisation)}
            suggestedStart={lastEnd}
          />
        )}
      </div>

      {trips.length === 0 ? (
        <EmptyState
          icon={<Car />}
          title="No trips logged yet"
          description="Start a trip above when you set off, or log one you've already done."
          action={<ButtonLink href="/mileage/new">Log trip</ButtonLink>}
        />
      ) : (
        <Card>
          <CardHeader
            title="Trips"
            description={`${trips.length} ${trips.length === 1 ? "trip" : "trips"} · ${formatKm(totalDistance(trips))}`}
          />
          <ul className="divide-y divide-border">
            {trips.map((trip) => {
              return (
                <li key={trip.id}>
                  <Link
                    href={`/mileage/${trip.id}/edit`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {trip.purpose || (
                          <span className="font-normal text-muted italic">
                            No purpose
                          </span>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {jobLabel(trip.jobId)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted tabular-nums">
                        {formatDate(trip.date)} ·{" "}
                        {trip.startOdometer.toLocaleString("en-NZ")} →{" "}
                        {trip.endOdometer.toLocaleString("en-NZ")}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">
                      {formatKm(tripDistance(trip))}
                    </p>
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
