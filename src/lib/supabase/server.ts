import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseSettings } from "./config";

/**
 * A Supabase client that acts AS THE LOGGED-IN USER: it sends their login
 * token (from cookies), so every query is filtered by row-level security.
 *
 * cache() gives one client per request, however many components ask.
 */
export const createSupabaseServerClient = cache(
  async (): Promise<SupabaseClient> => {
    const settings = supabaseSettings();
    if (!settings) throw new Error("Supabase is not configured");
    const cookieStore = await cookies();

    return createServerClient(settings.url, settings.publishableKey, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components can't set cookies (only Server Actions,
            // Route Handlers and the proxy can). That's fine: the proxy
            // refreshes the session cookies on every request anyway.
          }
        },
      },
    });
  },
);
