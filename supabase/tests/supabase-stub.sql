-- A minimal imitation of what a real Supabase database already has, so the
-- migration can be tested in PGlite (Postgres running inside Node).
--
--   * roles: anon (logged out), authenticated (logged in)
--   * auth.users and auth.uid(), which in Supabase reads the user ID from
--     the login token. Here it reads a setting the tests change.
--   * Supabase's default "grant everything" privileges on public tables

create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text not null
);

create function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

alter default privileges in schema public
  grant all on tables to anon, authenticated;
alter default privileges in schema public
  grant all on functions to anon, authenticated;

-- Supabase Storage: just enough of it for the storage policies in the
-- migrations (a bucket table, an objects table with RLS, foldername()).
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;

-- "a/b/c.jpg" → {a, b}: the folders, without the file name.
create function storage.foldername(name text) returns text[]
language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;

grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
