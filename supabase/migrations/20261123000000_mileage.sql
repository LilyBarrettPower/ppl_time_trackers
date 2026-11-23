-- ============================================================================
-- Vehicle mileage: business trips logged from the odometer.
-- Same conventions as the initial schema (see that file's header).
-- ============================================================================

create table public.mileage_trips (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  member_id uuid not null,
  -- Optional: business driving doesn't have to be for a client.
  job_id uuid,
  date date not null,
  start_odometer integer not null check (start_odometer between 0 and 9999999),
  end_odometer integer not null check (end_odometer between 0 and 9999999),
  purpose text not null default '' check (length(purpose) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The distance must be positive and plausible for one trip.
  constraint trip_distance check (end_odometer - start_odometer between 1 and 3000),
  foreign key (member_id, organisation_id) references public.members (id, organisation_id),
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id)
);
create index mileage_trips_member_date_idx
  on public.mileage_trips (organisation_id, member_id, date desc);
create index mileage_trips_job_idx on public.mileage_trips (job_id);

create trigger mileage_trips_updated_at before update on public.mileage_trips
  for each row execute function private.set_updated_at();

-- Anyone in the organisation, full access (like time entries).
alter table public.mileage_trips enable row level security;

create policy "organisation access" on public.mileage_trips
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

-- New tables get Supabase's default grants; logged-out visitors get nothing.
revoke all on public.mileage_trips from anon;
