-- ============================================================================
-- Xero: the connection to the business's Xero organisation, and a record
-- of what's been sent to Xero invoices (so nothing is sent twice).
-- Same conventions as the initial schema.
-- ============================================================================

-- One connection per business. It holds Xero's access keys, so logged-in
-- users get NO access to it at all (RLS on, no policies, privileges
-- revoked). Only the app's server, using the secret key, reads and writes it.
create table public.xero_connections (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  tenant_id text not null,
  tenant_name text not null default '',
  connection_id text not null,
  access_token text not null,
  refresh_token text not null,
  access_token_expires_at timestamptz not null,
  connected_by uuid not null,
  connected_at timestamptz not null default now()
);
alter table public.xero_connections enable row level security;
revoke all on public.xero_connections from anon, authenticated;

-- Lets the exports table check an entry belongs to the same business.
alter table public.time_entries
  add constraint time_entries_id_org_key unique (id, organisation_id);

-- What's gone onto Xero invoices: one row per time entry, or one row with
-- no entry for a fixed-price job's price.
create table public.xero_exports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  job_id uuid not null,
  time_entry_id uuid,
  invoice_id text not null,
  invoice_number text,
  sent_at timestamptz not null default now(),
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id) on delete cascade,
  foreign key (time_entry_id, organisation_id) references public.time_entries (id, organisation_id) on delete cascade
);
-- Each entry is sent once, and each job's fixed price is sent once.
create unique index xero_exports_entry_key on public.xero_exports (time_entry_id)
  where time_entry_id is not null;
create unique index xero_exports_fixed_price_key on public.xero_exports (job_id)
  where time_entry_id is null;
create index xero_exports_job_idx on public.xero_exports (organisation_id, job_id);

-- Anyone in the business can see what's been sent (the app only lets
-- owners and admins send).
alter table public.xero_exports enable row level security;

create policy "organisation access" on public.xero_exports
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

revoke all on public.xero_exports from anon;
