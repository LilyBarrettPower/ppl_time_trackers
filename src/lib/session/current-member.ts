import "server-only";
import { cookies } from "next/headers";
import { sampleStore } from "@/lib/data/sample/store";
import type { Member } from "@/types/domain";

/** Cookie that remembers which sample member you're "viewing as". */
export const MEMBER_COOKIE = "viewing_as";

/**
 * The member using the app right now.
 *
 * Until Stage 9 this comes from the "Viewing as" switcher. Afterwards it
 * will come from the Supabase login session, and only this function
 * needs to change: everything that calls it stays the same.
 *
 * Reads a cookie, so any component calling it must be inside <Suspense>.
 */
export async function getCurrentMember(): Promise<Member> {
  const cookieStore = await cookies();
  const id = cookieStore.get(MEMBER_COOKIE)?.value;
  const active = sampleStore.members.filter((m) => m.active);

  // Fall back to the first member if the cookie is missing or stale.
  return active.find((m) => m.id === id) ?? active[0];
}

/** Members who can be selected in the switcher. */
export function listActiveMembers(): Member[] {
  return sampleStore.members.filter((m) => m.active);
}
