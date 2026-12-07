-- ============================================================================
-- Job parts: parts and materials used on a job, with cost and sell prices,
-- so the job page can show the margin. Prices are stored as typed (incl. or
-- excl. GST) with the GST rate at the time. Same conventions as the initial
-- schema.
-- ============================================================================

create table public.job_parts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  job_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 200),
  quantity numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 100000),
  cost_cents integer not null default 0 check (cost_cents between 0 and 1000000000),
  cost_includes_gst boolean not null default false,
  sell_cents integer not null default 0 check (sell_cents between 0 and 1000000000),
  sell_includes_gst boolean not null default false,
  gst_rate_bps integer not null check (gst_rate_bps between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id) on delete cascade
);
create index job_parts_job_idx on public.job_parts (organisation_id, job_id);

create trigger job_parts_updated_at before update on public.job_parts
  for each row execute function private.set_updated_at();

-- Anyone in the organisation, full access (like time entries).
alter table public.job_parts enable row level security;

create policy "organisation access" on public.job_parts
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

revoke all on public.job_parts from anon;
