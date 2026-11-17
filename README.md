# Job Time Tracker

A time tracker for contractor businesses. It manages clients, jobs and rates, records time, and calculates billable amounts (excl. and incl. GST).

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres + Auth) · Cloudflare Workers via OpenNext

See [docs/architecture.md](docs/architecture.md) for the design decisions and the stage plan.

## Getting started

Requires Node.js 22 or later.

```bash
npm install
npm run dev        # http://localhost:3000
```

Out of the box the app uses built-in sample data. To use a real database and logins, follow [docs/supabase-setup.md](docs/supabase-setup.md).

## Scripts

| Command              | What it does                                   |
| -------------------- | ---------------------------------------------- |
| `npm run dev`        | Start the dev server with hot reload           |
| `npm run build`      | Production build                               |
| `npm run typecheck`  | Check TypeScript types without building        |
| `npm run lint`       | Find likely bugs and bad patterns (ESLint)     |
| `npm run test`       | Run unit tests once (Vitest)                   |
| `npm run test:watch` | Re-run tests as files change                   |
| `npm run format`     | Auto-format all files (Prettier)               |
| `npm run preview`    | Run the Cloudflare Worker build locally        |
| `npm run deploy`     | Build and deploy to Cloudflare                 |
| `npm run check`      | Typecheck + lint + test + format check, in one |

## Deploying

See [docs/cloudflare-deploy.md](docs/cloudflare-deploy.md). In short: `npx wrangler login`, `npx wrangler secret put SUPABASE_SECRET_KEY`, then `npm run deploy`.
