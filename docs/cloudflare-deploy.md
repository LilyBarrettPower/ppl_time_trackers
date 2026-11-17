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

## Bot protection (Turnstile)

The sign-up page uses [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/), a free "are you human?" check that usually just shows a tick. The browser widget gives the form a one-time token, and the sign-up action asks Cloudflare to confirm it **before** creating anything. A submit without a valid token is refused.

| Setting                | Local (`.dev.vars`)                            | Cloudflare                               |
| ---------------------- | ---------------------------------------------- | ---------------------------------------- |
| `TURNSTILE_SITE_KEY`   | Test key `1x00000000000000000000AA`            | `vars` in `wrangler.jsonc` (public)      |
| `TURNSTILE_SECRET_KEY` | Test key `1x0000000000000000000000000000000AA` | Encrypted secret (`wrangler secret put`) |

The local test keys always pass without a challenge, so you (and automated tests) can sign up locally. Cloudflare also has keys that always fail, useful for testing the refusal: secret `2x0000000000000000000000000000000AA`.

- The widget only works on the domains it allows. If you add a custom domain, add it to the widget too: `npx wrangler turnstile widget update 0x4AAAAAAGF9afBP_PWJ9Shd --domain ppl-time-tracker.powerperformanceltd.workers.dev --domain your.domain`.
- Automated browsers are (correctly) refused on the live site, so automated sign-up tests run locally with the test keys.

## Good to know

- **Windows:** OpenNext warns it's "not fully compatible with Windows". The build and a full test run worked on Windows; if a deploy ever fails mysteriously, try it from WSL.
- **Live address:** https://ppl-time-tracker.powerperformanceltd.workers.dev (a custom domain can be added later under the Worker's Settings → Domains & Routes).
- **Expected log warning:** "Next.js cannot guarantee that Cache Components will run as expected due to the current runtime's implementation of `setTimeout()`". Next can't apply a timing tweak on Workers; everything was tested and works. Revisit if pages ever hang.
- **Local preview errors** "Unable to enqueue" happen only with `npm run preview` opened as `127.0.0.1` (a Wrangler bug); open it as http://localhost:8787. They don't occur on Cloudflare.
- **Logs:** Cloudflare dashboard → Workers & Pages → `ppl-time-tracker` → Logs.
- **Rolling back:** dashboard → the Worker → Deployments lets you return to an earlier version.
- **Moving to another Supabase project:** update `.env.local` and the secret, then deploy again.
