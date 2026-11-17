-- ============================================================================
-- Initial schema for the job time tracker.
--
-- Mirrors src/types/domain.ts. Conventions:
--   * money in integer cents, durations in integer minutes, GST in basis points
--   * every business table has organisation_id, and row-level security (RLS)
--     makes the database itself refuse rows from another organisation
--   * "composite" foreign keys (id + organisation_id) make it impossible for
--     a job to point at another organisation's client, and so on
-- ============================================================================

-- Helpers live in a schema the API doesn't expose, so they can't be called
-- directly from the browser.
create schema if not exists private;

-- ─── Tables ─────────────────────────────────────────────────────────────────

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  currency text not null default 'NZD' check (currency ~ '^[A-Z]{3}$'),
  gst_registered boolean not null default true,
  gst_rate_bps integer not null default 1500 check (gst_rate_bps between 0 and 10000),
  hours_per_day numeric(4, 2) not null default 8 check (hours_per_day between 1 and 24),
  timezone text not null default 'Pacific/Auckland',
  default_hourly_rate_cents integer check (default_hourly_rate_cents >= 0),
  default_day_rate_cents integer check (default_day_rate_cents >= 0),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  -- The login. Unique: one login belongs to exactly one business.
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  email text not null,
  role text not null check (role in ('owner', 'admin', 'member')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create unique index members_org_email_key on public.members (organisation_id, lower(email));

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  contact_name text,
  email text,
  phone text,
  address text,
  notes text,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  gst_applies boolean not null default true,
  default_hourly_rate_cents integer check (default_hourly_rate_cents >= 0),
  default_day_rate_cents integer check (default_day_rate_cents >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create index clients_org_idx on public.clients (organisation_id);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  client_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  status text not null default 'active' check (status in ('active', 'on_hold', 'completed')),
  billing_type text not null check (billing_type in ('hourly', 'day', 'fixed')),
  hourly_rate_cents integer check (hourly_rate_cents >= 0),
  day_rate_cents integer check (day_rate_cents >= 0),
  fixed_price_cents integer check (fixed_price_cents >= 0),
  budget_cents integer check (budget_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  -- The client must belong to the SAME organisation as the job.
  foreign key (client_id, organisation_id) references public.clients (id, organisation_id),
  constraint fixed_jobs_have_a_price check (billing_type <> 'fixed' or fixed_price_cents is not null)
);
create index jobs_org_idx on public.jobs (organisation_id);
create index jobs_client_idx on public.jobs (client_id);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  job_id uuid not null,
  member_id uuid not null,
  date date not null,
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  description text not null default '',
  billable boolean not null default true,
  -- Snapshot of how the entry was billed when saved (see docs/architecture.md).
  billing_type text not null check (billing_type in ('hourly', 'day', 'fixed')),
  rate_cents integer check (rate_cents >= 0),
  hours_per_day numeric(4, 2) check (hours_per_day between 1 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id),
  foreign key (member_id, organisation_id) references public.members (id, organisation_id)
);
create index time_entries_org_date_idx on public.time_entries (organisation_id, date desc);
create index time_entries_job_idx on public.time_entries (job_id);
create index time_entries_member_idx on public.time_entries (member_id);

-- One running timer per member, so member_id is the primary key.
create table public.running_timers (
  member_id uuid primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  job_id uuid not null,
  description text not null default '',
  started_at timestamptz not null,
  foreign key (member_id, organisation_id) references public.members (id, organisation_id) on delete cascade,
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id) on delete cascade
);

-- ─── updated_at ─────────────────────────────────────────────────────────────

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger clients_updated_at before update on public.clients
  for each row execute function private.set_updated_at();
create trigger jobs_updated_at before update on public.jobs
  for each row execute function private.set_updated_at();
create trigger time_entries_updated_at before update on public.time_entries
  for each row execute function private.set_updated_at();

-- ─── Who is asking? ─────────────────────────────────────────────────────────
-- auth.uid() is the logged-in user (from their login token). These helpers
-- turn that into "their organisation" and "their role".
--
-- SECURITY DEFINER lets them read members even though members has RLS
-- (otherwise the members policy would need itself to decide who can read
-- members: an infinite loop). `search_path = ''` stops anyone swapping in
-- look-alike tables. Inactive members get NULL, so they can see nothing.

create function private.current_org_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select organisation_id from public.members
  where user_id = (select auth.uid()) and active
$$;

create function private.member_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.members
  where user_id = (select auth.uid()) and active
$$;

create function private.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.member_role()) in ('owner', 'admin'), false)
$$;

grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- ─── Row-level security ─────────────────────────────────────────────────────
-- With RLS on, a table returns NO rows unless a policy allows them. Policies
-- are "to authenticated", so logged-out visitors (anon) get nothing at all.
-- (select …) around the helper calls lets Postgres run them once per query
-- instead of once per row.

alter table public.organisations enable row level security;
alter table public.members enable row level security;
alter table public.clients enable row level security;
alter table public.jobs enable row level security;
alter table public.time_entries enable row level security;
alter table public.running_timers enable row level security;

-- Organisations: everyone in it can read; owners/admins can update.
create policy "read own organisation" on public.organisations
  for select to authenticated
  using (id = (select private.current_org_id()));

create policy "managers update own organisation" on public.organisations
  for update to authenticated
  using (id = (select private.current_org_id()) and (select private.is_manager()))
  with check (id = (select private.current_org_id()));

-- Members: everyone in the organisation can read the team. Owners/admins can
-- add and change members, but only owners can touch owner rows (so an admin
-- can't promote themselves or remove the owner). No delete policy: members
-- are deactivated, never deleted.
create policy "read own team" on public.members
  for select to authenticated
  using (organisation_id = (select private.current_org_id()));

create policy "managers add members" on public.members
  for insert to authenticated
  with check (
    organisation_id = (select private.current_org_id())
    and (select private.is_manager())
    and (role <> 'owner' or (select private.member_role()) = 'owner')
  );

create policy "managers change members" on public.members
  for update to authenticated
  using (
    organisation_id = (select private.current_org_id())
    and (select private.is_manager())
    and (role <> 'owner' or (select private.member_role()) = 'owner')
  )
  with check (
    organisation_id = (select private.current_org_id())
    and (role <> 'owner' or (select private.member_role()) = 'owner')
  );

-- Clients, jobs, time and timers: anyone in the organisation, full access
-- (matching the app's rule that every member sees and manages everything).
create policy "organisation access" on public.clients
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

create policy "organisation access" on public.jobs
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

create policy "organisation access" on public.time_entries
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

create policy "organisation access" on public.running_timers
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

-- ─── Column privileges ──────────────────────────────────────────────────────
-- RLS decides WHICH ROWS; privileges decide WHICH COLUMNS and operations.
-- Supabase grants everything by default, so narrow it down.

revoke all on all tables in schema public from anon;

-- Organisations are only created by create_organisation() below, never deleted.
revoke insert, update, delete on public.organisations from authenticated;
grant update (name, currency, gst_registered, gst_rate_bps, hours_per_day, timezone,
  default_hourly_rate_cents, default_day_rate_cents) on public.organisations to authenticated;

-- A member's organisation and login can't be changed after creation.
revoke insert, update, delete on public.members from authenticated;
grant insert (organisation_id, user_id, name, email, role) on public.members to authenticated;
grant update (name, email, role, active) on public.members to authenticated;

-- ─── Team safeguards (also checked in the app) ──────────────────────────────

create function private.protect_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id = (select auth.uid()) and old.active and not new.active then
    raise exception 'You can''t deactivate yourself.' using errcode = 'P0001';
  end if;

  if old.role = 'owner' and old.active and (new.role <> 'owner' or not new.active) then
    -- Lock the organisation row so two simultaneous demotions can't both
    -- pass this check and leave the business with no owner.
    perform 1 from public.organisations where id = old.organisation_id for update;
    if not exists (
      select 1 from public.members
      where organisation_id = old.organisation_id
        and id <> old.id and role = 'owner' and active
    ) then
      raise exception 'The business needs at least one active owner.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end $$;

create trigger members_protect_team before update on public.members
  for each row execute function private.protect_team();

-- ─── Sign-up ────────────────────────────────────────────────────────────────
-- Called right after someone signs up: creates their business and makes them
-- its owner, in one transaction. SECURITY DEFINER because organisations have
-- no insert policy; the function itself checks the caller.

create function public.create_organisation(org_name text, member_name text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  user_email text;
  new_org uuid;
begin
  if uid is null then
    raise exception 'Not signed in.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.members where user_id = uid) then
    raise exception 'This login already belongs to a business.' using errcode = 'P0001';
  end if;

  select email into user_email from auth.users where id = uid;

  insert into public.organisations (name) values (trim(org_name))
    returning id into new_org;
  insert into public.members (organisation_id, user_id, name, email, role)
    values (new_org, uid, trim(member_name), lower(user_email), 'owner');

  return new_org;
end $$;

revoke execute on function public.create_organisation(text, text) from public, anon;
grant execute on function public.create_organisation(text, text) to authenticated;
