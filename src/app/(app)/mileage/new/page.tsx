import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { TripForm } from "@/components/mileage/trip-form";
import { buildJobOptions } from "@/components/time/job-options";
import { repo } from "@/lib/data";
import { todayIn } from "@/lib/domain/dates";
import { getCurrentMember } from "@/lib/session/current-member";
import { createTrip } from "../actions";

export const metadata = { title: "Log trip" };

export default async function NewTripPage() {
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [organisation, jobs, clients, latest] = await Promise.all([
    repo.organisations.get(orgId),
    repo.jobs.list(orgId),
    repo.clients.list(orgId, { status: "all" }),
    repo.mileage.latestTrip(orgId, member.id),
  ]);
  if (!organisation) throw new Error("Organisation not found");

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/mileage">Mileage</BackLink>
      <PageHeader title="Log trip" />
      <TripForm
        action={createTrip}
        jobs={buildJobOptions(jobs, clients, organisation)}
        today={todayIn(organisation.timezone)}
        suggestedStart={latest?.endOdometer}
        submitLabel="Save trip"
      />
    </div>
  );
}
