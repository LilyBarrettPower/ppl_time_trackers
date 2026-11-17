import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { toMember, type MemberRow } from "@/lib/data/supabase/mappers";
import { sampleStore } from "@/lib/data/sample/store";
import { isSupabaseMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Member } from "@/types/domain";

/** Cookie that remembers which sample member you're "viewing as". */
export const MEMBER_COOKIE = "viewing_as";

/**
 * The member using the app right now. The ONLY way code asks "who is this?"
 *
 *  - Supabase mode: the logged-in user's member record. Not logged in,
 *    no business yet, or deactivated → sent to sign in.
 *  - Sample mode: whoever is picked in the "Viewing as" switcher.
 *
 * Reads cookies, so callers must sit inside <Suspense>. cache() means the
 * lookup happens once per request, however many components call it.
 */
export const getCurrentMember = cache(async (): Promise<Member> => {
  return isSupabaseMode() ? memberFromLogin() : memberFromSwitcher();
});

async function memberFromLogin(): Promise<Member> {
  const supabase = await createSupabaseServerClient();

  // getClaims() verifies the login token's signature. (Never trust
  // getSession() on the server: it reads the cookie without verifying it.)
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: row, error } = await supabase
    .from("members")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle<MemberRow>();
  if (error) throw new Error(`Database error: ${error.message}`);

  // Deactivated members can't see their own row (row-level security hides
  // everything from them), so both cases end here.
  if (!row || !row.active) redirect("/auth/signout?reason=no-access");
  return toMember(row);
}

async function memberFromSwitcher(): Promise<Member> {
  const cookieStore = await cookies();
  const id = cookieStore.get(MEMBER_COOKIE)?.value;
  const active = listActiveMembers();
  // Fall back to the first member if the cookie is missing or stale.
  return active.find((m) => m.id === id) ?? active[0];
}

/** Members who can be selected in the sample-mode switcher. */
export function listActiveMembers(): Member[] {
  return sampleStore.members.filter((m) => m.active);
}
