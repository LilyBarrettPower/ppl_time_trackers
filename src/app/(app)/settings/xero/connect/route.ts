import { NextResponse, type NextRequest } from "next/server";
import { canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { authorizeUrl } from "@/lib/xero/api";
import { XERO_STATE_COOKIE, xeroSettings } from "@/lib/xero/config";

/**
 * GET /settings/xero/connect: sends an owner or admin to Xero to approve
 * access. A random "state" value goes along and comes back with Xero's
 * reply; the callback checks it matches this browser's cookie, so nobody
 * can trick someone's browser into connecting the wrong Xero.
 */
export async function GET(request: NextRequest) {
  const member = await getCurrentMember();
  const settings = xeroSettings();
  const back = new URL("/settings/xero", request.url);
  if (!canManage(member) || !settings) return NextResponse.redirect(back);

  const state = crypto.randomUUID();
  const redirectUri = new URL(
    "/settings/xero/callback",
    request.url,
  ).toString();
  const response = NextResponse.redirect(
    authorizeUrl(settings, { redirectUri, state }),
  );
  response.cookies.set(XERO_STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    // "lax" still sends it when Xero redirects back (a top-level GET).
    sameSite: "lax",
    path: "/settings/xero",
    maxAge: 10 * 60,
  });
  return response;
}
