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
- **Timers** are stored on the server (one per member: job, description, start moment). The browser only displays the elapsed time, so a timer survives closing the browser and can be stopped from another device. Starting a new timer saves the running one. Stopping truncates to whole minutes (minimum 1). Timers over 24 hours aren't saved automatically.
- **Time zones:** "today", date ranges and timer times use the organisation's `timezone`, never the server's (Cloudflare runs in UTC).
- **Period reports count time-based billing only** (hourly and day-rate entries in the range). A fixed price isn't earned per period, so fixed-price jobs get their own section (price, hours in the period, hours to date, effective rate). Client pages still show all-time totals including fixed prices.
- **Report GST** is calculated per client, then added up; amounts in different currencies are never combined.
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
│   ├── data/       Repository interfaces + implementations (sample now, Supabase later)
│   └── validation/ Zod schemas
└── types/          Shared TypeScript types
```

**Repository pattern:** pages and Server Actions call `repo` from `lib/data` (e.g. `repo.clients.list(orgId)`), never the data source directly. Every method takes an `organisationId`. Interfaces live in `lib/data/repositories.ts`. Moving from sample data to Supabase means adding a new implementation and changing one line in `lib/data/index.ts`.

**Data flow:** Server Components read data, Server Actions change it, and Client Components are used only for interactivity (forms, the timer). Each Server Action: (1) identifies the caller with `getCurrentMember()`, (2) checks permission where the action is restricted (settings and team), (3) validates input with Zod, (4) scopes the change to the caller's organisation, then (5) returns field errors (`FormState`) or redirects. Forms use React's `useActionState`. Hiding a button in a page is only a courtesy; the check inside the action is what protects the data.

**Forms after a failed save:** React resets a form after its action runs, so actions return the typed `values` to refill it. A `<select>` resets to the option it was first rendered with, so the shared `Select` component is keyed on its `defaultValue` to pick up the returned value.

**Redirects and the layout:** a `redirect()` from an action renders the new page but not the shared layout. Actions that change something shown in the layout (members, in the "Viewing as" switcher) call `revalidatePath("/", "layout")` first. Actions that stay on the page call `refresh()`, which re-renders the layout too.

**Freshness, not caching:** data is read fresh on every request (the repository's reads call `connection()`). We deliberately don't use `"use cache"` for business data: on Cloudflare each isolate would hold its own cache, so teammates could see stale numbers. We can revisit this for specific slow queries later.

**One loader per report:** the reports page and `/reports/export` (a Route Handler) both use `loadReport()`, so a download always matches the page. Note that Next.js bundles pages and route handlers separately, which is why the sample store lives on `globalThis` (otherwise each bundle would get its own copy).

**Charts:** data marks use `--chart-1` (light `#0d9488`, dark `#0f9e8f`), not the button accent. Both were checked with the dataviz palette validator (lightness band, chroma floor, contrast).

**Next.js 16 note:** `cacheComponents` is enabled. Pages are pre-rendered where possible, and request-time data must sit inside `<Suspense>`. **Rule: every page that reads data gets a `loading.tsx` in its own folder** (re-exporting `PageSkeleton`). The dev server reports any route that breaks this. Components using `usePathname()` in the shared layout are also wrapped in `<Suspense>`. Pages that stream can't change their HTTP status, so `notFound()` shows the not-found UI with status 200, which is fine for a private app. The docs are in `node_modules/next/dist/docs/`.

**Current user:** `getCurrentMember()` in `lib/session/` is the only way code asks "who is using the app?" For now it reads the `viewing_as` cookie set by the member switcher. In Stage 9 it will read the Supabase session instead, and nothing that calls it changes.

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
9. Supabase (schema, auth, row-level security, swap repository)
10. Deploy to Cloudflare
