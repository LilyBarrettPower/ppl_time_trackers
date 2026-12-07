# Architecture

This is the record of the agreed design and the reasons behind it. Update it when a decision changes.

## Hosting constraints (Cloudflare)

- The app runs on Cloudflare Workers through the OpenNext adapter (`@opennextjs/cloudflare`).
- Workers are short-lived isolates, so **nothing in memory survives between requests**. All persistent data goes in Supabase. The in-memory sample store is for local development only.
- Use web-standard APIs and avoid Node-only features such as reading files from disk at runtime.

## Domain model

```
Organisation ──< Member
     │
     └──< Client ──< Job ──< TimeEntry >── Member
```

| Entity       | Key fields                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Organisation | name, currency (NZD), gstRegistered, gstRateBps (1500), hoursPerDay (8), timezone (Pacific/Auckland), defaultHourlyRate, defaultDayRate |
| RunningTimer | member (one each), job, description, startedAt                                                                                          |
| Member       | name, email, role (`owner` / `admin` / `member`), active                                                                                |
| Client       | name, contact details, currency, gstApplies, defaultHourlyRate, defaultDayRate, archived                                                |
| Job          | client, name, status, **billingType** (`hourly` / `day` / `fixed`), hourlyRate?, dayRate?, fixedPrice?, budget?                         |
| TimeEntry    | job, member, date, start/end or durationMinutes, description, billable, **snapshot of billingType + rate**                              |

## Business rules

- **Money** is stored as integer cents (`8500` = $85.00). This avoids floating-point errors.
- **Durations** are stored as integer minutes.
- **All prices are entered excl. GST.**
- **GST** is calculated once, on the subtotal (not per line), at `gstRateBps` (1500 = 15%). It applies only when the organisation is GST registered **and** the client has `gstApplies`. Overseas clients can be zero-rated.
- Totals display as **Subtotal (excl. GST) · GST · Total (incl. GST)**.
- **Budgets** apply to hourly and day-rate jobs only (a fixed price is its own budget).
- **Billing types:**
  - Hourly: hours × hourly rate
  - Day rate: (hours ÷ hoursPerDay) × day rate. Time is always logged in hours, and days are the exact fraction.
  - Fixed: the fixed price. Time is still tracked, which gives an _effective hourly rate_.
- **Rate fallback:** time entry override → job rate → client default → organisation default.
- **Rate snapshot:** each time entry stores the rate and billing type in effect when it was saved, so later rate changes never alter past amounts.
- **Editing entries never silently re-prices them** (`snapshotForSave`). Keeping the same job keeps the saved rate and billing type. Moving to a different job, or clearing the rate field, works the rate out again.
- **Timers** are stored on the server (one per member: job, description, start moment). The browser only displays the elapsed time, so a timer survives closing the browser and can be stopped from another device. Pressing Stop opens a box for the description and billable tick; the time is frozen at that press, but nothing is saved (and the timer stays on the server) until it's confirmed. Starting a timer on another job shows the same box first; confirming saves the old timer and starts the new one from the moment of switching. The server refuses to start a timer over a running one, so this can't be skipped. Saving truncates to whole minutes (minimum 1). Timers over 24 hours aren't saved automatically.
- **Time zones:** "today", date ranges and timer times use the organisation's `timezone`, never the server's (Cloudflare runs in UTC).
- **Period reports count time-based billing only** (hourly and day-rate entries in the range). A fixed price isn't earned per period, so fixed-price jobs get their own section (price, hours in the period, hours to date, effective rate). Client pages still show all-time totals including fixed prices.
- **Report GST** is calculated per client, then added up; amounts in different currencies are never combined.
- **Mileage** records business trips from the odometer: date, start and end readings (distance = end − start, never stored), an optional job, and a purpose. Trips belong to the member who logged them; only they can see and change them in the app. A trip can also be started with just the start reading and finished later (even on another device) with the end reading: the started trip is kept on the server in `open_trips` (one per member, like running timers), dated the day it started, and shown as a reminder on every page until it's finished or cancelled. Finishing applies the same checks as logging a whole trip. Nothing is calculated from trips yet.
- **Receipts**: photos of receipts, kept until they're marked processed. The browser shrinks each photo to a 2000px JPEG plus a 480px thumbnail before uploading (`lib/receipts/prepare-image.ts`), which also turns iPhone HEIC into JPEG. The server checks the files really are JPEGs and within size, then stores them in the private `receipts` Storage bucket under `<organisation id>/`; Storage policies only allow each business its own folder. Pages show them through signed links that last an hour. In sample mode the photos are kept in memory and served by `/receipts/file`. Anyone in the business can see and process receipts.
- **Xero** (`lib/xero`): owners and admins connect one Xero organisation (OAuth 2.0 authorization code flow, `/settings/xero/connect` → Xero → `/settings/xero/callback`, with a state cookie). The tokens are stored in `xero_connections`, which logged-in users can't access at all; only the server's secret key reads it. Access tokens last 30 minutes and are refreshed when needed; refresh tokens are single-use, so each new one is saved immediately. **Send to Xero** on a job adds every entry not yet sent (and a fixed price, once) to a new draft invoice or an existing draft for the client: one line per entry, excl. GST, hours (or days) × the entry's saved rate, non-billable and fixed-price time at $0. The client is matched to a Xero contact by name (or created); lines use the Sales account (200, else the first income account) and GST on Income / Zero Rated per client. Adding to a draft resends its existing lines, because Xero replaces an invoice's lines with the ones sent. Sent items are recorded in `xero_exports` (unique per entry and per fixed price), shown as "In Xero", and never sent again. Requests carry an `Idempotency-Key`, so a retried send can't create a duplicate. Nothing is read back from Xero. `lib/xero/testing/fake-xero.ts` is a pretend Xero for tests.
- **Job parts**: parts and materials on a job, each with a quantity, a cost price and a sell price. Each price is stored as typed with whether it includes GST, plus the GST rate at the time (0 if not GST registered), so later rate changes never alter it; editing the prices re-snapshots the rate. Blank prices are $0.00. Profit and margin compare prices excl. GST (`lib/domain/parts.ts`): profit = (sell − cost) × quantity, margin = profit ÷ sell. Parts are shown on the job page and in the job PDF (with cost, sell, profit and margin, since the PDF is for the business); they don't yet feed into billing totals, reports or Xero.
- **Job PDF export** (`lib/pdf`) is a timesheet: dates, times, people, descriptions and hours, with no rates or amounts, then the job's parts with their cost, sell, profit and margin. It's made in the browser (the PDF library is only downloaded when used), because Cloudflare limits CPU time per request. Geist is embedded (`public/fonts`) because PDFs' built-in fonts have no macrons.
- **CSV export** has one row per entry, amounts excl. GST plus a "GST applies" column (the accounting system calculates GST on the invoice total). Text that a spreadsheet could run as a formula is prefixed with `'`.
- **Permissions:** every member sees all of the organisation's data, including amounts, and can manage clients, jobs and time. Owners and admins can also change business settings and manage the team. Members see settings read-only.
- **Team rules** (`lib/domain/team.ts`): only owners can create or change owners (so an admin can't promote themselves and remove the owner); nobody can deactivate themselves; there must always be at least one active owner. Emails are unique within an organisation (they'll be the login).
- **Members are deactivated, never deleted**, so their name stays on the time they logged. Deactivated members can't be selected (or, from Stage 9, sign in), but their time stays in reports. A running timer is left alone rather than discarded.
- **Changing settings never re-prices saved time:** entries keep their snapshot rate and hours per day. GST, however, is worked out when totals are shown, so changing GST registration or rate also changes totals for past periods. (Invoices, if added later, should store their GST.)

## Code organisation

```
src/
├── app/            Routes only (thin pages). (app)/ = pages with the app shell
├── components/
│   ├── ui/         Generic building blocks (Button, Input, Card…)
│   ├── layout/     Sidebar, mobile nav, page header
│   └── <feature>/  clients/, jobs/, time/, dashboard/, settings/
├── lib/
│   ├── domain/     Pure business logic + tests. No React, no database imports.
│   ├── data/       Repository interfaces + implementations (sample/, supabase/)
│   ├── supabase/   Supabase clients (server, admin) and the mode switch
│   ├── auth/       Sign-in/up actions, login management (admin key)
│   └── validation/ Zod schemas
└── types/          Shared TypeScript types
```

`supabase/migrations/` holds the database schema as SQL; `supabase/tests/` tests it (and its security rules) in PGlite. `src/proxy.ts` refreshes logins on each request.

**Repository pattern:** pages and Server Actions call `repo` from `lib/data` (e.g. `repo.clients.list(orgId)`), never the data source directly. Every method takes an `organisationId`. Interfaces live in `lib/data/repositories.ts`. `lib/data/index.ts` picks the implementation: Supabase when its settings are present, otherwise the sample data. The Supabase version reads all pages of large results (Supabase returns at most 1,000 rows per request and silently stops there).

**Data flow:** Server Components read data, Server Actions change it, and Client Components are used only for interactivity (forms, the timer). Each Server Action: (1) identifies the caller with `getCurrentMember()`, (2) checks permission where the action is restricted (settings and team), (3) validates input with Zod, (4) scopes the change to the caller's organisation, then (5) returns field errors (`FormState`) or redirects. Forms use React's `useActionState`. Hiding a button in a page is only a courtesy; the check inside the action is what protects the data.

**Forms after a failed save:** React resets a form after its action runs, so actions return the typed `values` to refill it. A `<select>` resets to the option it was first rendered with, so the shared `Select` component is keyed on its `defaultValue` to pick up the returned value.

**Redirects and the layout:** a `redirect()` from an action renders the new page but not the shared layout. Actions that change something shown in the layout (members, in the "Viewing as" switcher) call `revalidatePath("/", "layout")` first. Actions that stay on the page call `refresh()`, which re-renders the layout too.

**Freshness, not caching:** data is read fresh on every request (the repository's reads call `connection()`). We deliberately don't use `"use cache"` for business data: on Cloudflare each isolate would hold its own cache, so teammates could see stale numbers. We can revisit this for specific slow queries later.

**One loader per report:** the reports page and `/reports/export` (a Route Handler) both use `loadReport()`, so a download always matches the page. Note that Next.js bundles pages and route handlers separately, which is why the sample store lives on `globalThis` (otherwise each bundle would get its own copy).

**Charts:** data marks use `--chart-1` (light `#0d9488`, dark `#0f9e8f`), not the button accent. Both were checked with the dataviz palette validator (lightness band, chroma floor, contrast).

**Next.js 16 note:** `cacheComponents` is enabled. Pages are pre-rendered where possible, and request-time data must sit inside `<Suspense>`. **Rule: every page that reads data gets a `loading.tsx` in its own folder** (re-exporting `PageSkeleton`). The dev server reports any route that breaks this. Components using `usePathname()` in the shared layout are also wrapped in `<Suspense>`. Pages that stream can't change their HTTP status, so `notFound()` shows the not-found UI with status 200, which is fine for a private app. The docs are in `node_modules/next/dist/docs/`.

**Current user:** `getCurrentMember()` in `lib/session/` is the only way code asks "who is using the app?" In Supabase mode it verifies the login token (`getClaims()`, never the unverified `getSession()`) and loads that login's member record; no login → `/login`, no active membership → signed out with an explanation. In sample mode it reads the `viewing_as` cookie set by the switcher.

**Styling:** colours are semantic tokens defined in `src/app/globals.css` (`bg-surface`, `text-muted`, `bg-accent`…), with light and dark values. Components never hard-code colours. `/ui-kit` shows every component.

## Stages

1. ✅ Project setup
2. ✅ Types, Zod schemas, sample data, billing + GST functions with tests
3. ✅ App shell, UI components, "Viewing as" member switcher
4. ✅ Clients (repository layer, list/view/create/edit/archive)
5. ✅ Jobs (list with filters, view, create, edit; billing types, rates, budgets)
6. ✅ Time tracking (time log with filters, manual entry with live preview, server-side timer, edit/delete)
7. ✅ Dashboard & reports (week/month dashboard with chart and budgets, reports by client/job/member, CSV export)
8. ✅ Team & settings (business settings, team management with roles, permission checks in pages and actions)
9. ✅ Supabase (schema with row-level security, email + password logins, public sign-up, Supabase repositories). Setup: [supabase-setup.md](supabase-setup.md)
10. ✅ Deploy to Cloudflare (OpenNext on Workers, secret key as an encrypted Worker secret). Guide: [cloudflare-deploy.md](cloudflare-deploy.md)

## Supabase

- **Two modes.** With `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` set, the app uses Supabase and real logins; without them it uses the sample data, so it always runs. The "Viewing as" switcher only exists in sample mode.
- **Three layers of security.** (1) `proxy.ts` sends logged-out visitors to `/login` (a convenience). (2) `getCurrentMember()` and the permission checks in every page and Server Action. (3) **Row-level security** in Postgres: every table only returns rows from the caller's organisation, and inactive members see nothing. Even a bug in the app can't leak another business's data.
- **Database rules mirror the app rules:** owners/admins manage settings and the team; only owners change owners; nobody deactivates themselves; at least one active owner (a trigger, which locks the organisation row so two simultaneous changes can't both pass). Column privileges stop a member being moved to another login or business.
- **Composite foreign keys** (`(client_id, organisation_id)` → clients) make it impossible for a job, time entry or timer to reference another organisation's rows.
- **Sign-up** (public): creates the login with the admin API (already confirmed, so no email is needed), signs in, then calls `create_organisation()`, a database function that creates the business and its owner in one transaction. Each failed step undoes the earlier ones.
- **Adding a member:** the admin sets a starting password. The login is created first, then the member row linked to it (removed again if that fails). Changing a member's email also changes their login email.
- **The secret key** (`SUPABASE_SECRET_KEY`) bypasses RLS. It's used only in `lib/auth/accounts.ts` for managing logins, always after permission checks, and `server-only` stops it reaching the browser. Business data always uses the logged-in user's own client.
- **Bot protection:** sign-up requires a Cloudflare Turnstile token, verified on the server before any login is created (`lib/auth/turnstile.ts`). It fails closed: no token, an invalid token, a token for another action, or Cloudflare being unreachable all refuse the sign-up. Settings are read at request time, so the local test keys can never be baked into the deployed page.
- **Known gap:** no "forgot password" yet (an owner/admin can't reset a password either; needs an email provider or an admin reset page).
