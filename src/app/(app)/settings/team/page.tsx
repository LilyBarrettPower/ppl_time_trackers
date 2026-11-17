import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/layout/avatar";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { repo } from "@/lib/data";
import { cn } from "@/lib/cn";
import {
  canEditMember,
  canManage,
  ROLE_LABELS,
  sortMembers,
} from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await getCurrentMember();
  const members = sortMembers(await repo.members.list(me.organisationId));
  const manager = canManage(me);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Settings"
        description="Business details, GST, rates and team members."
        actions={
          manager && (
            <ButtonLink href="/settings/team/new">
              <Plus className="size-4" aria-hidden />
              Add member
            </ButtonLink>
          )
        }
      />
      <SettingsTabs active="team" />

      <Card>
        <ul className="divide-y divide-border">
          {members.map((m) => {
            const content = (
              <>
                <Avatar
                  name={m.name}
                  className={cn(!m.active && "bg-subtle text-muted")}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "truncate font-medium",
                        !m.active && "text-muted",
                      )}
                    >
                      {m.name}
                    </span>
                    {m.id === me.id && <Badge tone="accent">You</Badge>}
                    {!m.active && <Badge tone="warning">Inactive</Badge>}
                  </div>
                  <p className="truncate text-sm text-muted">{m.email}</p>
                </div>
                <Badge>{ROLE_LABELS[m.role]}</Badge>
              </>
            );
            const rowClass = "flex items-center gap-4 px-4 py-3.5 sm:px-5";
            return (
              <li key={m.id}>
                {canEditMember(me, m) ? (
                  <Link
                    href={`/settings/team/${m.id}/edit`}
                    className={cn(
                      rowClass,
                      "transition-colors hover:bg-subtle",
                    )}
                  >
                    {content}
                    <ChevronRight
                      className="size-4 shrink-0 text-muted"
                      aria-hidden
                    />
                  </Link>
                ) : (
                  <div className={rowClass}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <p className="mt-3 text-sm text-muted">
        {manager
          ? "Deactivated members can't log time, but their past time stays in reports."
          : "Only owners and admins can add or change members."}
      </p>
    </div>
  );
}
