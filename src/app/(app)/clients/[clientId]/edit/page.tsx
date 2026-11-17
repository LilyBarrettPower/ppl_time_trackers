import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClientForm } from "@/components/clients/client-form";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { repo } from "@/lib/data";
import { getCurrentMember } from "@/lib/session/current-member";
import type { ClientId } from "@/types/domain";
import { updateClient } from "../../actions";

export const metadata: Metadata = { title: "Edit client" };

export default async function EditClientPage({
  params,
}: PageProps<"/clients/[clientId]/edit">) {
  const { clientId } = await params;
  const member = await getCurrentMember();
  const orgId = member.organisationId;

  const [client, organisation] = await Promise.all([
    repo.clients.get(orgId, clientId as ClientId),
    repo.organisations.get(orgId),
  ]);
  if (!client) notFound();
  if (!organisation) throw new Error("Organisation not found");

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={`/clients/${client.id}`}>{client.name}</BackLink>
      <PageHeader title="Edit client" />
      <ClientForm
        // .bind pre-fills the first argument (the client ID), producing
        // an action with the (previousState, formData) shape the form expects.
        action={updateClient.bind(null, client.id)}
        client={client}
        orgDefaults={{
          currency: organisation.currency,
          hourlyRateCents: organisation.defaultHourlyRateCents,
          dayRateCents: organisation.defaultDayRateCents,
        }}
        submitLabel="Save changes"
        cancelHref={`/clients/${client.id}`}
      />
    </div>
  );
}
