import "server-only";
import { repo } from "@/lib/data";
import type { OrganisationId } from "@/types/domain";
import { createXeroApi, type XeroApi } from "./api";
import { xeroSettings } from "./config";

/**
 * An API client for the business's Xero connection, or null if Xero isn't
 * set up or connected. Callers must check permission first: this reads
 * the stored Xero keys.
 */
export async function xeroApiFor(
  orgId: OrganisationId,
): Promise<XeroApi | null> {
  const settings = xeroSettings();
  if (!settings) return null;
  const connection = await repo.xeroConnections.get(orgId);
  if (!connection) return null;
  return createXeroApi({
    settings,
    connection,
    save: (updated) => repo.xeroConnections.save(updated),
  });
}

/** For pages: is Xero available, and to which organisation is it connected? */
export async function xeroStatus(orgId: OrganisationId) {
  if (!xeroSettings()) return { configured: false as const };
  const connection = await repo.xeroConnections.get(orgId);
  return {
    configured: true as const,
    connection: connection && {
      tenantName: connection.tenantName,
      connectedBy: connection.connectedBy,
      connectedAt: connection.connectedAt,
    },
  };
}
