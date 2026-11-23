import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { DeleteTripButton } from "@/components/mileage/delete-trip-button";
import { TripForm } from "@/components/mileage/trip-form";
import { buildJobOptions } from "@/components/time/job-options";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import type { MileageTripId } from "@/types/domain";
import { updateTrip } from "../../actions";

export const metadata: Metadata = { title: "Edit trip" };

export default async function EditTripPage({
  params,
}: PageProps<"/mileage/[tripId]/edit">) {
  const { tripId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const trip = await repo.mileage.getTrip(orgId, tripId as MileageTripId);
  // Trips belong to the member who logged them (it's their vehicle).
  if (!trip || trip.memberId !== member.id) notFound();

  const [organisation, jobs, clients] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  // Keep the trip's own job available even if it's since been completed.
  const include = trip.jobId ? [trip.jobId] : [];

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/mileage">Mileage</BackLink>
      <PageHeader
        title="Edit trip"
        actions={<DeleteTripButton tripId={trip.id} />}
      />
      <TripForm
        action={updateTrip.bind(null, trip.id)}
        trip={trip}
        jobs={buildJobOptions(jobs, clients, organisation, include)}
        today={todayIn(organisation.timezone)}
        submitLabel="Save changes"
      />
    </div>
  );
}
