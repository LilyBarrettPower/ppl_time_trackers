import { PageHeader } from "@/components/layout/page-header";
import { OrganisationForm } from "@/components/settings/organisation-form";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { repo } from "@/lib/data";
import { listTimeZones, todayIn } from "@/lib/domain/dates";
import { canManage } from "@/lib/domain/team";
import { formatDate } from "@/lib/format";
import { getCurrentMember } from "@/lib/session/current-member";
import { updateOrganisation } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const member = await getCurrentMember();
  const organisation = await repo.organisations.get(member.organisationId);
  if (!organisation) throw new Error("Organisation not found");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Settings"
        description="Business details, GST, rates and team members."
      />
      <SettingsTabs active="business" />
      <OrganisationForm
        action={updateOrganisation}
        organisation={organisation}
        timeZones={listTimeZones()}
        todayLabel={formatDate(todayIn(organisation.timezone))}
        canEdit={canManage(member)}
      />
    </div>
  );
}
