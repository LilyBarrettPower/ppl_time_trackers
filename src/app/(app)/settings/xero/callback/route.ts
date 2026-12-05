import { NextResponse, type NextRequest } from "next/server";
import { repo } from "@/lib/data";
import { canManage } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  exchangeCode,
  listConnections,
  pickTenant,
  XeroError,
} from "@/lib/xero/api";
import { XERO_STATE_COOKIE, xeroSettings } from "@/lib/xero/config";

/**
 * GET /settings/xero/callback: where Xero sends the person back after they
 * approve (or decline) access. Swaps the one-time code for tokens and
 * saves the connection, then returns to the Xero settings page.
 */
export async function GET(request: NextRequest) {
  const member = await getCurrentMember();
  const settings = xeroSettings();
  const params = request.nextUrl.searchParams;
  const done = (outcome: string) => {
    const response = NextResponse.redirect(
      new URL(`/settings/xero?${outcome}`, request.url),
    );
    response.cookies.delete({
      name: XERO_STATE_COOKIE,
      path: "/settings/xero",
    });
    return response;
  };

  if (!settings || !canManage(member)) return done("error=not-allowed");
  // Declined in Xero, or something went wrong there.
  if (params.get("error")) return done("error=declined");

  const expected = request.cookies.get(XERO_STATE_COOKIE)?.value;
  const code = params.get("code");
  if (!expected || params.get("state") !== expected || !code) {
    return done("error=expired");
  }

  try {
    const redirectUri = new URL(
      "/settings/xero/callback",
      request.url,
    ).toString();
    const tokens = await exchangeCode(settings, { code, redirectUri });
    const connections = await listConnections(settings, tokens.accessToken);
    const tenant = pickTenant(connections, tokens.accessToken);
    if (!tenant) return done("error=no-organisation");

    await repo.xeroConnections.save({
      organisationId: member.organisationId,
      tenantId: tenant.tenantId,
      tenantName: tenant.tenantName ?? "Xero",
      connectionId: tenant.id,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.expiresAt.toISOString(),
      connectedBy: member.id,
      connectedAt: new Date().toISOString(),
    });
    return done("connected=1");
  } catch (error) {
    if (error instanceof XeroError) return done("error=failed");
    throw error;
  }
}
