/**
 * Which data source is the app using?
 *
 * If the Supabase settings are present (in .env.local, or in Cloudflare's
 * settings when deployed), the app uses Supabase with real logins.
 * Otherwise it falls back to the in-memory sample data and the "Viewing as"
 * switcher, so the app always runs, even without an account.
 *
 * NEXT_PUBLIC_ variables are copied into the browser bundle at build time.
 * That's fine for these two: the URL and publishable key are designed to
 * be public, because row-level security protects the data. The SECRET key
 * has no NEXT_PUBLIC_ prefix, so it never leaves the server.
 */
export function supabaseSettings() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && publishableKey ? { url, publishableKey } : null;
}

export const isSupabaseMode = (): boolean => supabaseSettings() !== null;
