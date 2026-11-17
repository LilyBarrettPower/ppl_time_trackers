import { LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/lib/auth/actions";
import { ROLE_LABELS } from "@/lib/domain/team";
import type { Member } from "@/types/domain";
import { Avatar } from "./avatar";

/** Supabase mode: who's logged in, with a sign-out button. */
export function UserMenu({
  member,
  compact = false,
}: {
  member: Pick<Member, "name" | "role">;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <Link href="/settings/account" aria-label={`Account: ${member.name}`}>
        <Avatar name={member.name} />
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border px-2.5 py-2">
      <Link
        href="/settings/account"
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <Avatar name={member.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {member.name}
          </span>
          <span className="block text-xs text-muted">
            {ROLE_LABELS[member.role]}
          </span>
        </span>
      </Link>
      {/* A form, so signing out is a POST: a link (GET) could be triggered by another site. */}
      <form action={signOut}>
        <button
          type="submit"
          aria-label="Sign out"
          title="Sign out"
          className="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-foreground"
        >
          <LogOut className="size-4" aria-hidden />
        </button>
      </form>
    </div>
  );
}
