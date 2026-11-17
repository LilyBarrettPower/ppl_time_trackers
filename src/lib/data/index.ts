import "server-only";
import { connection } from "next/server";
import { isSupabaseMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Repositories } from "./repositories";
import { createSampleRepositories } from "./sample/sample-repositories";
import { sampleStore } from "./sample/store";
import { createSupabaseRepositories } from "./supabase/supabase-repositories";

/**
 * THE data source for the whole app. Pages and actions only ever use
 * `repo`; they don't know or care which implementation is behind it.
 *
 *  - Supabase settings present → Postgres, as the logged-in user.
 *  - Otherwise → the in-memory sample data. `connection` makes its reads
 *    wait for a real request (a Supabase read already does, because it
 *    reads the login cookie).
 */
export const repo: Repositories = isSupabaseMode()
  ? createSupabaseRepositories(createSupabaseServerClient)
  : createSampleRepositories(sampleStore, { beforeRead: connection });

export type * from "./repositories";
