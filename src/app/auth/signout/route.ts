import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Signs out and goes to the login page with an explanation.
 *
 * getCurrentMember() sends people here when they're logged in but have no
 * access (deactivated, or no business). Pages can't change cookies while
 * rendering, but a Route Handler can. (The normal "Sign out" button uses
 * a Server Action, a POST, instead.)
 */
export async function GET(request: NextRequest) {
  if (isSupabaseMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const url = new URL("/login", request.url);
  const reason = request.nextUrl.searchParams.get("reason");
  if (reason === "no-access") url.searchParams.set("reason", reason);
  return NextResponse.redirect(url);
}
