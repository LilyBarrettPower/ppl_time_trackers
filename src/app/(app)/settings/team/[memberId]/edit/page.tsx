import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { MemberForm } from "@/components/settings/member-form";
import { MemberStatusForm } from "@/components/settings/member-status-form";
import { NoPermission } from "@/components/settings/no-permission";
import { repo } from "@/lib/data";
import { assignableRoles, canEditMember, canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import type { MemberId } from "@/types/domain";
import { setMemberActive, updateMember } from "../../../actions";

export const metadata: Metadata = { title: "Edit member" };

export default async function EditMemberPage({
  params,
}: PageProps<"/settings/team/[memberId]/edit">) {
  const { memberId } = await params;
  const me = await getCurrentMember();
  const member = await repo.members.get(
    me.organisationId,
    memberId as MemberId,
  );
  if (!member) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/settings/team">Team</BackLink>
      <PageHeader title={`Edit ${member.name}`} />
      {canEditMember(me, member) ? (
        <div className="space-y-6">
          <MemberForm
            action={updateMember.bind(null, member.id)}
            member={member}
            roles={assignableRoles(me)}
            submitLabel="Save changes"
          />
          {/* You can't deactivate yourself, so don't offer it. */}
          {member.id !== me.id && (
            <MemberStatusForm action={setMemberActive} member={member} />
          )}
        </div>
      ) : (
        <NoPermission
          description={
            canManage(me)
              ? "Only an owner can change an owner."
              : "Only owners and admins can manage the team."
          }
        />
      )}
    </div>
  );
}
