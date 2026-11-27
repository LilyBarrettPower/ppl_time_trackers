-- ============================================================================
-- Receipts: photos of receipts, kept until they've been processed.
-- The photos go in a private Storage bucket, in a folder per organisation
-- ("<organisation id>/<receipt id>.jpg"); this table records the details.
-- Same conventions as the initial schema.
-- ============================================================================

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  member_id uuid not null,
  job_id uuid,
  date date not null,
  note text not null default '' check (length(note) <= 500),
  status text not null default 'to_process' check (status in ('to_process', 'processed')),
  image_path text not null,
  thumb_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The photos must be in this organisation's folder.
  constraint receipt_paths check (
    image_path like organisation_id::text || '/%'
    and thumb_path like organisation_id::text || '/%'
  ),
  foreign key (member_id, organisation_id) references public.members (id, organisation_id),
  foreign key (job_id, organisation_id) references public.jobs (id, organisation_id)
);
create index receipts_org_status_idx on public.receipts (organisation_id, status, date desc);

create trigger receipts_updated_at before update on public.receipts
  for each row execute function private.set_updated_at();

-- Anyone in the organisation, full access (like time entries).
alter table public.receipts enable row level security;

create policy "organisation access" on public.receipts
  for all to authenticated
  using (organisation_id = (select private.current_org_id()))
  with check (organisation_id = (select private.current_org_id()));

revoke all on public.receipts from anon;

-- ─── Photo storage ──────────────────────────────────────────────────────────
-- A private bucket (no public links): photos are shown through short-lived
-- signed links. JPEG only, up to 6 MB (the app shrinks photos first).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 6291456, array['image/jpeg'])
on conflict (id) do nothing;

-- People can only see, add and remove photos in their own organisation's
-- folder. No update policy: photos are never changed, only replaced.
create policy "receipts: read own organisation" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "receipts: add to own organisation" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );

create policy "receipts: remove from own organisation" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select private.current_org_id())::text
  );
