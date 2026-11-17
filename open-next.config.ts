import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

/**
 * How OpenNext adapts the Next.js build for Cloudflare Workers.
 *
 * Cache: our pages read live data on every request; only their empty
 * "shells" are prerendered at build time. Those never change until the
 * next deploy, so they're served straight from the static files. No
 * storage bucket (R2/KV) is needed.
 */
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
