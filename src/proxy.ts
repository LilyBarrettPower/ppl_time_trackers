import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseSettings } from "@/lib/supabase/config";

/** Pages anyone can open without logging in. */
const PUBLIC_PATHS = ["/login", "/signup", "/auth/"];

/**
 * Runs before every page request (Next.js 16 calls this "proxy"; it used
 * to be "middleware"). Two jobs, in Supabase mode only:
 *
 *  1. Keep the login fresh. Login tokens expire after an hour; asking
 *     Supabase for the user here refreshes an expired token and writes the
 *     new cookies onto the response before the page renders.
 *  2. Send logged-out visitors to /login.
 *
 * This is a convenience, NOT the security boundary: getCurrentMember()
 * checks again in every page and Server Action, and row-level security
 * checks again in the database.
 */
export async function proxy(request: NextRequest) {
  const settings = supabaseSettings();
  if (!settings) return NextResponse.next(); // sample mode: nothing to do

  let response = NextResponse.next({ request });

  const supabase = createServerClient(settings.url, settings.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        // Update the request (so the page sees the new token) and the
        // response (so the browser stores it).
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Headers that stop a CDN caching a response containing a login.
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // getClaims() verifies the token, refreshing it if it has expired.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (!loggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Skip static files and images: they don't need a login check.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
