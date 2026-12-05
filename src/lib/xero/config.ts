/**
 * Xero settings, read at request time.
 *
 * XERO_CLIENT_ID and XERO_CLIENT_SECRET come from the app registered at
 * developer.xero.com (see docs/xero-setup.md). Without them the Xero
 * features stay hidden. The secret is a Cloudflare secret in production
 * and lives in .dev.vars locally, like the Supabase secret key.
 */

export interface XeroUrls {
  authorize: string;
  token: string;
  connections: string;
  api: string;
}

const XERO_URLS: XeroUrls = {
  authorize: "https://login.xero.com/identity/connect/authorize",
  token: "https://identity.xero.com/connect/token",
  connections: "https://api.xero.com/connections",
  api: "https://api.xero.com/api.xro/2.0",
};

/**
 * What the app asks Xero for permission to do: create and edit invoices,
 * find and add contacts, read accounts and tax rates, and stay connected
 * (offline_access) without logging in to Xero every time.
 */
export const XERO_SCOPES = [
  "offline_access",
  "accounting.invoices",
  "accounting.contacts",
  "accounting.settings.read",
].join(" ");

export interface XeroSettings {
  clientId: string;
  clientSecret: string;
  urls: XeroUrls;
}

export function xeroSettings(): XeroSettings | null {
  const clientId = process.env.XERO_CLIENT_ID;
  const clientSecret = process.env.XERO_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  // For automated tests only: point everything at a pretend Xero.
  const testServer = process.env.XERO_TEST_SERVER_URL;
  const urls = testServer
    ? {
        authorize: `${testServer}/authorize`,
        token: `${testServer}/token`,
        connections: `${testServer}/connections`,
        api: `${testServer}/api.xro/2.0`,
      }
    : XERO_URLS;
  return { clientId, clientSecret, urls };
}

/** Opens a draft invoice in Xero, ready to edit. */
export function xeroInvoiceLink(invoiceId: string): string {
  return `https://go.xero.com/AccountsReceivable/Edit.aspx?InvoiceID=${encodeURIComponent(invoiceId)}`;
}

/** The cookie that ties Xero's reply to the browser that asked (see /settings/xero/connect). */
export const XERO_STATE_COOKIE = "xero_oauth_state";
