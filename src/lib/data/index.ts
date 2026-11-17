import "server-only";
import { connection } from "next/server";
import type { Repositories } from "./repositories";
import { createSampleRepositories } from "./sample/sample-repositories";
import { sampleStore } from "./sample/store";

/**
 * THE data source for the whole app. This is the one line that changes
 * when Supabase arrives in Stage 9.
 *
 * `connection` makes every read wait for a real request, so pages show
 * live data instead of a snapshot taken at build time.
 */
export const repo: Repositories = createSampleRepositories(sampleStore, {
  beforeRead: connection,
});

export type * from "./repositories";
