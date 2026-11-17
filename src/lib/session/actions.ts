"use server";
/**
 * Server Actions: functions that run on the server but can be called
 * directly from a form in the browser. The "use server" line at the top
 * is what makes every export in this file one.
 */
import { cookies } from "next/headers";
import { isSupabaseMode } from "@/lib/supabase/config";
import { listActiveMembers, MEMBER_COOKIE } from "./current-member";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function switchMember(formData: FormData): Promise<void> {
  // Sample mode only. With real logins, pretending to be someone else
  // would be a security hole, so this does nothing.
  if (isSupabaseMode()) return;

  const memberId = formData.get("memberId");

  // Never trust input from the browser: confirm it's a real, active member.
  const member = listActiveMembers().find((m) => m.id === memberId);
  if (!member) return;

  const cookieStore = await cookies();
  cookieStore.set(MEMBER_COOKIE, member.id, {
    httpOnly: true, // not readable by JavaScript in the browser
    sameSite: "lax", // not sent on requests from other websites
    secure: process.env.NODE_ENV === "production", // HTTPS only when deployed
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
  });
  // Setting a cookie in a Server Action makes Next.js re-render the page
  // with the new value in the same round trip, so nothing else is needed.
}
