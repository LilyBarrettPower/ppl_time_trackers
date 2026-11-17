import type { Metadata } from "next";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { MemberForm } from "@/components/settings/member-form";
import { NoPermission } from "@/components/settings/no-permission";
import { assignableRoles, canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { isSupabaseMode } from "@/lib/supabase/config";
import { createMember } from "../../actions";

export const metadata: Metadata = { title: "Add member" };

export default async function NewMemberPage() {
  const me = await getCurrentMember();

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/settings/team">Team</BackLink>
      <PageHeader
        title="Add member"
        description={
          isSupabaseMode()
            ? "They can sign in straight away with the starting password you choose."
            : "They can be picked in “Viewing as” straight away."
        }
      />
      {canManage(me) ? (
        <MemberForm
          action={createMember}
          roles={assignableRoles(me)}
          submitLabel="Add member"
          askPassword={isSupabaseMode()}
        />
      ) : (
        <NoPermission />
      )}
    </div>
  );
}
