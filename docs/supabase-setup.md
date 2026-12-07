# Connecting Supabase

Without these steps the app runs on built-in sample data with a "Viewing as" switcher. With them, it uses a real Postgres database and real logins.

## 1. Create a project

1. Sign up at [supabase.com](https://supabase.com) (the free plan is enough).
2. **New project**. Pick a name, a strong database password (save it in your password manager), and the region closest to you (e.g. _Sydney_ for New Zealand).
3. Wait a minute or two while it's set up.

## 2. Create the tables

1. In the project, open **SQL Editor** → **New query**.
2. Paste the whole of [`supabase/migrations/20261117000000_initial_schema.sql`](../supabase/migrations/20261117000000_initial_schema.sql) and click **Run**. It should say "Success. No rows returned".
3. Check **Table Editor**: you should see `organisations`, `members`, `clients`, `jobs`, `time_entries` and `running_timers`, each marked as having RLS enabled.

Then run each later file in that folder, oldest first (currently [`20261123000000_mileage.sql`](../supabase/migrations/20261123000000_mileage.sql), which adds `mileage_trips`, [`20261124000000_open_trips.sql`](../supabase/migrations/20261124000000_open_trips.sql), which adds `open_trips`, and [`20261127000000_receipts.sql`](../supabase/migrations/20261127000000_receipts.sql), which adds `receipts` and the private `receipts` photo bucket, and [`20261206000000_xero.sql`](../supabase/migrations/20261206000000_xero.sql), which adds `xero_connections` and `xero_exports`, and [`20261207000000_job_parts.sql`](../supabase/migrations/20261207000000_job_parts.sql), which adds `job_parts`). If a later change to the app needs a database change, it will come as a new file in the same folder (its name starts with a date, so the files sort in the order they were written). Then run just that new file. Never re-run one you've already run: it would fail, because the tables it creates already exist.

## 3. Copy the keys into `.env.local` and `.dev.vars`

1. Copy `.env.example` to a new file called `.env.local` in the project folder.
2. In Supabase, open **Project Settings**:
   - **Data API**: copy the project URL into `NEXT_PUBLIC_SUPABASE_URL`. Use just `https://<your-project>.supabase.co`; remove any `/rest/v1/` from the end (the Supabase library adds that itself).
   - **API Keys**: copy the _publishable_ key (`sb_publishable_…`) into `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Create a file called `.dev.vars` containing one line, `SUPABASE_SECRET_KEY=sb_secret_…`, using a _secret_ key from **API Keys**. (Not in `.env.local`: see [cloudflare-deploy.md](cloudflare-deploy.md) for why.)
4. Restart `npm run dev`.

`.env.local` and `.dev.vars` are ignored by git. **Never commit or share the secret key**: it bypasses all security rules. The publishable key is designed to be public.

## 4. Sign up

Open the app. You'll be sent to **Sign in**; choose **Create an account**. That creates your business with you as its owner. Add your team under **Settings → Team**, giving each person a starting password.

No email settings are needed: accounts are created already confirmed, so Supabase never has to send a confirmation email.

## Going back to sample data

Empty the three values in `.env.local` (or rename the file) and restart.
