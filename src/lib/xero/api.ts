/**
 * Talking to Xero: the OAuth 2.0 login ("authorization code" flow) and a
 * small client for the Accounting API that keeps its access token fresh.
 *
 *  - Access tokens last 30 minutes; the client refreshes them as needed.
 *  - Refresh tokens are single-use: every refresh returns a new one, which
 *    is saved straight away.
 *  - Every API call names the Xero organisation in a "xero-tenant-id"
 *    header.
 *
 * `fetchImpl` is injectable so tests can use a pretend Xero.
 */
import type { XeroConnection } from "@/types/domain";
import { XERO_SCOPES, type XeroSettings } from "./config";

type Fetch = typeof fetch;

/** Something went wrong with Xero; `message` is fit to show a person. */
export class XeroError extends Error {
  constructor(
    message: string,
    /** True when the fix is to connect Xero again. */
    readonly reconnect = false,
  ) {
    super(message);
    this.name = "XeroError";
  }
}

const RECONNECT =
  "The connection to Xero has expired or been removed. Connect Xero again in Settings.";

// ─── Login ──────────────────────────────────────────────────────────────────

/** Where to send the person to approve access in Xero. */
export function authorizeUrl(
  settings: XeroSettings,
  { redirectUri, state }: { redirectUri: string; state: string },
): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: settings.clientId,
    redirect_uri: redirectUri,
    scope: XERO_SCOPES,
    state,
  });
  return `${settings.urls.authorize}?${params}`;
}

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

async function tokenRequest(
  settings: XeroSettings,
  body: URLSearchParams,
  fetchImpl: Fetch,
  now: Date,
): Promise<TokenSet> {
  const response = await fetchImpl(settings.urls.token, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${settings.clientId}:${settings.clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!response.ok || !data.access_token || !data.refresh_token) {
    // invalid_grant: the refresh token was used, expired or revoked.
    if (data.error === "invalid_grant") throw new XeroError(RECONNECT, true);
    throw new XeroError(
      `Xero didn't accept the login (${data.error ?? response.status}).`,
    );
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(now.getTime() + (data.expires_in ?? 1800) * 1000),
  };
}

/** After the person approves: swap the one-time code for tokens. */
export function exchangeCode(
  settings: XeroSettings,
  { code, redirectUri }: { code: string; redirectUri: string },
  fetchImpl: Fetch = fetch,
  now = new Date(),
): Promise<TokenSet> {
  return tokenRequest(
    settings,
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }),
    fetchImpl,
    now,
  );
}

export function refreshTokens(
  settings: XeroSettings,
  refreshToken: string,
  fetchImpl: Fetch = fetch,
  now = new Date(),
): Promise<TokenSet> {
  return tokenRequest(
    settings,
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    fetchImpl,
    now,
  );
}

export interface XeroTenantConnection {
  id: string;
  tenantId: string;
  tenantType: string;
  tenantName: string | null;
  authEventId?: string;
  updatedDateUtc?: string;
}

/** The Xero organisations this login has given the app access to. */
export async function listConnections(
  settings: XeroSettings,
  accessToken: string,
  fetchImpl: Fetch = fetch,
): Promise<XeroTenantConnection[]> {
  const response = await fetchImpl(settings.urls.connections, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new XeroError(
      `Couldn't list Xero organisations (${response.status}).`,
    );
  }
  return (await response.json()) as XeroTenantConnection[];
}

/** Removes the app's access to the Xero organisation. */
export async function deleteConnection(
  settings: XeroSettings,
  accessToken: string,
  connectionId: string,
  fetchImpl: Fetch = fetch,
): Promise<void> {
  await fetchImpl(
    `${settings.urls.connections}/${encodeURIComponent(connectionId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
  );
}

/** The login event an access token came from (a claim in the token). */
function authenticationEventId(accessToken: string): string | null {
  try {
    const payload = accessToken.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const claims = JSON.parse(json) as { authentication_event_id?: string };
    return claims.authentication_event_id ?? null;
  } catch {
    return null;
  }
}

/**
 * Which Xero organisation to use: one approved in THIS login (people may
 * have connected others before), else the most recently updated.
 */
export function pickTenant(
  connections: readonly XeroTenantConnection[],
  accessToken: string,
): XeroTenantConnection | null {
  const organisations = connections.filter(
    (c) => c.tenantType === "ORGANISATION",
  );
  const eventId = authenticationEventId(accessToken);
  const fromThisLogin = organisations.filter(
    (c) => eventId && c.authEventId === eventId,
  );
  const candidates = fromThisLogin.length ? fromThisLogin : organisations;
  return (
    [...candidates].sort((a, b) =>
      (b.updatedDateUtc ?? "").localeCompare(a.updatedDateUtc ?? ""),
    )[0] ?? null
  );
}

// ─── Accounting API ─────────────────────────────────────────────────────────

interface XeroErrorBody {
  Message?: string;
  Detail?: string;
  Elements?: { ValidationErrors?: { Message?: string }[] }[];
}

/** Xero's error responses → one sentence for a person. */
function explain(status: number, body: XeroErrorBody): string {
  const validation = (body.Elements ?? [])
    .flatMap((e) => e.ValidationErrors ?? [])
    .map((v) => v.Message)
    .filter(Boolean);
  if (validation.length) return `Xero said: ${validation.join(" ")}`;
  if (status === 403) {
    return "Xero refused: the connection doesn't have permission. Connect Xero again in Settings.";
  }
  if (status === 429) {
    return "Xero is limiting requests right now. Wait a minute and try again.";
  }
  return `Xero said: ${body.Message ?? body.Detail ?? `error ${status}`}`;
}

export interface XeroApi {
  get<T>(path: string, query?: Record<string, string>): Promise<T>;
  send<T>(
    method: "POST" | "PUT",
    path: string,
    body: unknown,
    options?: { idempotencyKey?: string },
  ): Promise<T>;
}

/**
 * An API client for one connection. Refreshes the access token when it's
 * about to expire and saves the new tokens with `save`.
 */
export function createXeroApi({
  settings,
  connection,
  save,
  fetchImpl = fetch,
  now = () => new Date(),
}: {
  settings: XeroSettings;
  connection: XeroConnection;
  save: (connection: XeroConnection) => Promise<void>;
  fetchImpl?: Fetch;
  now?: () => Date;
}): XeroApi {
  let current = connection;

  async function accessToken(): Promise<string> {
    const expiresAt = new Date(current.accessTokenExpiresAt).getTime();
    // Refresh a minute early, so it can't expire mid-request.
    if (expiresAt - 60_000 > now().getTime()) return current.accessToken;
    const tokens = await refreshTokens(
      settings,
      current.refreshToken,
      fetchImpl,
      now(),
    );
    current = {
      ...current,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.expiresAt.toISOString(),
    };
    // Saved at once: the old refresh token no longer works.
    await save(current);
    return current.accessToken;
  }

  async function request<T>(
    method: string,
    path: string,
    {
      query,
      body,
      idempotencyKey,
    }: {
      query?: Record<string, string>;
      body?: unknown;
      idempotencyKey?: string;
    } = {},
  ): Promise<T> {
    const url = new URL(`${settings.urls.api}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      url.searchParams.set(key, value);
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${await accessToken()}`,
      "xero-tenant-id": current.tenantId,
      Accept: "application/json",
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    const response = await fetchImpl(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401) throw new XeroError(RECONNECT, true);
    const data = (await response.json().catch(() => ({}))) as T & XeroErrorBody;
    if (!response.ok) throw new XeroError(explain(response.status, data));
    return data;
  }

  return {
    get: (path, query) => request("GET", path, { query }),
    send: (method, path, body, options) =>
      request(method, path, { body, ...options }),
  };
}
