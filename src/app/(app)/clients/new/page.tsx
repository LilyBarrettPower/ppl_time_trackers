import { ClientForm } from "@/components/clients/client-form";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import { createClient } from "../actions";

export const metadata = { title: "New client" };

export default async function NewClientPage() {
  const member = await getCurrentMember();
  const organisation = await repo.organisations.get(member.organisationId);
  if (!organisation) throw new Error("Organisation not found");

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/clients">Clients</BackLink>
      <PageHeader title="New client" />
      <ClientForm
        action={createClient}
        orgDefaults={{
          currency: organisation.currency,
          hourlyRateCents: organisation.defaultHourlyRateCents,
          dayRateCents: organisation.defaultDayRateCents,
        }}
        submitLabel="Create client"
        cancelHref="/clients"
      />
    </div>
  );
}
