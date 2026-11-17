import "server-only";
import { createSampleData } from "./seed";

/**
 * The in-memory sample database, shared by all requests on this server.
 *
 * TEMPORARY: Stage 4 wraps this in repository functions so pages never
 * touch it directly. It resets whenever the dev server restarts, and on
 * Cloudflare each isolate would get its own copy, which is why real data
 * must live in Supabase.
 */
export const sampleStore = createSampleData();
