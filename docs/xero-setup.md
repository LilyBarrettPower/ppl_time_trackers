# Connecting Xero

The app sends a job's time to draft invoices in Xero. For that it needs its own "app" registered with Xero, which gives it two keys. This is a one-time setup.

## 1. Create the Xero app

1. Go to [developer.xero.com/app/manage](https://developer.xero.com/app/manage) and log in with your Xero login.
2. Click **New app**.
3. Fill in:
   - **App name:** anything, e.g. `PPL Time Tracker`.
   - **Integration type:** **Web app**.
   - **Company or application URL:** `https://ppl-time-tracker.powerperformanceltd.workers.dev`
   - **Redirect URI:** `https://ppl-time-tracker.powerperformanceltd.workers.dev/settings/xero/callback`
4. Tick the terms and click **Create app**.
5. In the app's **Configuration** page, add a second redirect URI for running the app on your computer: `http://localhost:3000/settings/xero/callback`. Click **Save**.
6. Still in **Configuration**: copy the **Client id**, then click **Generate a secret** and copy the **Client secret** straight away (Xero only shows it once).

New Xero apps start on Xero's free **Starter** plan, which allows up to 5 connected organisations: plenty for one business.

## 2. Give the keys to the app

**On Cloudflare (the live site)**, in the project folder:

```bash
npx wrangler secret put XERO_CLIENT_ID
npx wrangler secret put XERO_CLIENT_SECRET
```

Paste each value when asked. (The client id isn't secret, but keeping both together is simplest.)

**On your computer**, add two lines to `.dev.vars` (the file that already holds the Supabase secret key):

```
XERO_CLIENT_ID=…
XERO_CLIENT_SECRET=…
```

Never put the client secret in `.env.local` or commit it: anyone with it could pretend to be the app.

## 3. Connect

1. Open the app, go to **Settings → Xero** and click **Connect to Xero**. (Only owners and admins see this.)
2. Log in to Xero, choose your organisation and click **Allow access**.
3. You're returned to the app, which shows **Connected to _your organisation_**.

## Using it

On a job's page, **Send to Xero** (next to Export PDF) adds every time entry not already sent to either a **new draft invoice** or one of the client's **existing draft invoices**. Then open the invoice in Xero to check it, add anything else, and approve it as usual.

- One line per entry, excl. GST: hours (or days for day-rate jobs) × the rate saved on the entry. Non-billable time is included at $0, marked "(no charge)".
- Fixed-price jobs: the agreed price is one line, the first time only; the time is listed at $0.
- The client is matched to a Xero contact with the same name, or added as a new contact.
- Lines go to your **Sales** account (code 200, or the first income account) with **15% GST on Income**, or **Zero Rated** for clients marked as not charged GST.
- Entries that have been sent show **In Xero** and are never sent again, even if you delete the lines in Xero. Nothing comes back from Xero.
- Xero works out line amounts as quantity × rate, so an odd duration (e.g. 50 minutes = 0.8333 hours) can differ from the app's figure by a cent.

## Disconnecting

**Settings → Xero → Disconnect** removes the app's access in Xero too. You can also remove it from Xero's side under **Settings → Connected apps**; the app will then ask you to connect again.
