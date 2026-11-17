/**
 * Cloudflare Turnstile: a "are you human?" check on the sign-up page.
 *
 * The widget in the browser produces a one-time token. That proves nothing
 * on its own (a bot can post any text it likes), so the server sends the
 * token to Cloudflare with our SECRET key and only continues if Cloudflare
 * confirms it.
 *
 * Settings are read at request time from TURNSTILE_SITE_KEY (public) and
 * TURNSTILE_SECRET_KEY (secret). With neither set, there's no check (e.g.
 * sample data). With only the site key set, sign-up is refused rather than
 * left unprotected by mistake.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** The action name given to the widget, checked again on the server. */
export const TURNSTILE_ACTION = "signup";

export function turnstileSiteKey(): string | null {
  return process.env.TURNSTILE_SITE_KEY || null;
}

export type TurnstileResult = { ok: true } | { ok: false; message: string };

const NOT_VERIFIED: TurnstileResult = {
  ok: false,
  message:
    "We couldn't confirm you're human. Please complete the check and try again.",
};

interface SiteverifyResponse {
  success: boolean;
  action?: string;
  "error-codes"?: string[];
}

export async function verifyTurnstile(
  token: FormDataEntryValue | null,
  remoteIp: string | null,
  {
    siteKey = process.env.TURNSTILE_SITE_KEY,
    secretKey = process.env.TURNSTILE_SECRET_KEY,
    fetchImpl = fetch,
  }: {
    siteKey?: string;
    secretKey?: string;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<TurnstileResult> {
  if (!siteKey && !secretKey) return { ok: true }; // not switched on
  if (!secretKey) {
    return { ok: false, message: "Sign-up is temporarily unavailable." };
  }
  if (typeof token !== "string" || token === "") return NOT_VERIFIED;

  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let result: SiteverifyResponse;
  try {
    const response = await fetchImpl(VERIFY_URL, { method: "POST", body });
    result = (await response.json()) as SiteverifyResponse;
  } catch {
    // If Cloudflare can't be reached, fail closed: no check, no account.
    return {
      ok: false,
      message: "We couldn't check you're human just now. Please try again.",
    };
  }

  if (!result.success) return NOT_VERIFIED;
  // A token made for a different widget action doesn't count.
  if (result.action && result.action !== TURNSTILE_ACTION) return NOT_VERIFIED;
  return { ok: true };
}
