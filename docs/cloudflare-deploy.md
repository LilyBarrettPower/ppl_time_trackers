# Deploying to Cloudflare

The app runs on **Cloudflare Workers**, adapted by [OpenNext](https://opennext.js.org/cloudflare). Data stays in Supabase; Cloudflare only runs the code.

## One-time setup

1. Create a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Log Wrangler (Cloudflare's command-line tool) in to it. This opens your browser:

   ```bash
   npx wrangler login
   ```

3. Store the Supabase secret key as an **encrypted Cloudflare secret** (paste it when asked):

   ```bash
   npx wrangler secret put SUPABASE_SECRET_KEY
   ```

## Deploy

```bash
npm run deploy
```

This builds the app, adapts it for Workers and uploads it. The first deploy prints the address, e.g. `https://ppl-time-tracker.<your-subdomain>.workers.dev`. Run it again whenever you want to publish changes.

`npm run preview` runs the same Worker on your computer first (at http://localhost:8787).

## Where settings live

| Setting                                                            | Local        | Cloudflare                                                                  |
| ------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local` | Built into the app at deploy time from `.env.local` (they're public anyway) |
| `SUPABASE_SECRET_KEY`                                              | `.dev.vars`  | Encrypted secret (`wrangler secret put`)                                    |

**Why the secret isn't in `.env.local`:** OpenNext copies everything in `.env*` files into the deployed code, so a secret there would sit in plain text inside the Worker. `.dev.vars` isn't copied; `next.config.ts` loads it for local development.

## Good to know

- **Windows:** OpenNext warns it's "not fully compatible with Windows". The build and a full test run worked on Windows; if a deploy ever fails mysteriously, try it from WSL.
- **Live address:** https://ppl-time-tracker.powerperformanceltd.workers.dev (a custom domain can be added later under the Worker's Settings → Domains & Routes).
- **Expected log warning:** "Next.js cannot guarantee that Cache Components will run as expected due to the current runtime's implementation of `setTimeout()`". Next can't apply a timing tweak on Workers; everything was tested and works. Revisit if pages ever hang.
- **Local preview errors** "Unable to enqueue" happen only with `npm run preview` opened as `127.0.0.1` (a Wrangler bug); open it as http://localhost:8787. They don't occur on Cloudflare.
- **Logs:** Cloudflare dashboard → Workers & Pages → `ppl-time-tracker` → Logs.
- **Rolling back:** dashboard → the Worker → Deployments lets you return to an earlier version.
- **Moving to another Supabase project:** update `.env.local` and the secret, then deploy again.
