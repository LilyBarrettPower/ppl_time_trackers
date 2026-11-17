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
