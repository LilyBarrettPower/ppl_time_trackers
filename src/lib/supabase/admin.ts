import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseSettings } from "./config";

/**
 * A Supabase client with the SECRET key. It BYPASSES row-level security,
 * so it's used for exactly one job: managing logins (creating accounts at
 * sign-up and when an admin adds a member, changing a login's email).
 * Business data always goes through the user's own client instead.
 *
 * "server-only" makes the build fail if this file is ever imported into
 * code that runs in the browser.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  const settings = supabaseSettings();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!settings || !secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is not configured");
  }
  return createClient(settings.url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
