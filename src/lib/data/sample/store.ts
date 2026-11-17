import "server-only";
import { createSampleData, type SampleDataset } from "./seed";

/**
 * The in-memory sample database, shared by all requests on this server.
 *
 * Why globalThis and not just `export const store = createSampleData()`?
 * Next.js bundles pages and route handlers (like the CSV export)
 * separately, and each bundle gets its OWN copy of this module. A plain
 * module variable would give them two different stores, so an entry
 * saved from a page would be missing from the export. globalThis is one
 * object per server process, so every bundle sees the same data.
 *
 * TEMPORARY: a real database (Supabase, Stage 9) is the shared source of
 * truth and makes this unnecessary. The data resets when the server
 * restarts, and on Cloudflare each isolate would have its own copy.
 */
const globalForStore = globalThis as typeof globalThis & {
  __sampleStore?: SampleDataset;
};

export const sampleStore: SampleDataset = (globalForStore.__sampleStore ??=
  createSampleData());
