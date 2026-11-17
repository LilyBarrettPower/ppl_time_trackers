import { existsSync } from "node:fs";
import type { NextConfig } from "next";

/**
 * Server-only secrets (SUPABASE_SECRET_KEY) live in .dev.vars, not .env.local.
 *
 * Why: when building for Cloudflare, OpenNext copies everything in the
 * .env files into the deployed Worker code, so a secret there would sit in
 * plain text inside the bundle. In production the secret is an encrypted
 * Cloudflare secret instead. Locally, this line loads it for `next dev`
 * and `next start`. (.dev.vars is also the file Wrangler reads for local
 * previews, so one file serves both.)
 */
if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
