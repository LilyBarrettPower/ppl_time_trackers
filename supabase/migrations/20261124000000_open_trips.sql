-- ============================================================================
-- Trips in progress: the start odometer reading is saved when a trip starts,
-- and the end reading added when it finishes (which moves it to
-- mileage_trips). Like running_timers: one per member, so member_id is the
-- primary key. Same conventions as the initial schema.
-- ============================================================================

create table public.open_trips (
  member_id uuid primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  job_id uuid,
  date date not null,
  start_odometer integer not null check (start_odometer between 0 and 9999999),
  purpose text not null default '' check (length(purpose) <= 500),
  started_at timestamptz not null,
  foreign key (member_id, organisation_id) references public.members (id, organisation_id) on delete cascade,
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id) on delete cascade
);

-- Anyone in the organisation, full access (like running timers).
alter table public.open_trips enable row level security;

create policy "organisation access" on public.open_trips
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

-- New tables get Supabase's default grants; logged-out visitors get nothing.
revoke all on public.open_trips from anon;
