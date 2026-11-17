import { Suspense } from "react";
import {
  getCurrentMember,
  listActiveMembers,
} from "@/lib/session/current-member";
import { cn } from "@/lib/cn";
import { isSupabaseMode } from "@/lib/supabase/config";
import { MemberSwitcherForm } from "./member-switcher-form";
import { UserMenu } from "./user-menu";

/**
 * Server half of the switcher: reads the cookie and hands plain data to
 * the client half.
 */
async function MemberSwitcherInner({ compact }: { compact?: boolean }) {
  const current = await getCurrentMember();
  // Real logins: show who is signed in instead of a switcher.
  if (isSupabaseMode()) return <UserMenu member={current} compact={compact} />;

  const members = listActiveMembers().map(({ id, name }) => ({ id, name }));

  return (
    <MemberSwitcherForm
      // `key` resets the form when the member changes, so the dropdown
      // shows the new selection.
      key={current.id}
      members={members}
      current={{ id: current.id, name: current.name, role: current.role }}
      compact={compact}
    />
  );
}

/**
 * Reading a cookie can only happen at request time, so this part sits in
 * <Suspense>. The rest of the page is prerendered as a static shell and
 * shows the fallback placeholder until the switcher streams in.
 */
export function MemberSwitcher({ compact = false }: { compact?: boolean }) {
  return (
    <Suspense
      fallback={
        <div
          className={cn(
            "animate-pulse rounded-lg bg-subtle",
            compact ? "size-8 rounded-full" : "h-[54px]",
          )}
        />
      }
    >
      <MemberSwitcherInner compact={compact} />
    </Suspense>
  );
}
