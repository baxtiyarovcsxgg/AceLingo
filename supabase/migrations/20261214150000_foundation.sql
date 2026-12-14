-- Task 1.9: database foundation.
-- Decisions: docs/adr/0013-database-foundation.md. Invariants: supabase/tests/database/000_security_invariants.test.sql.

-- ---------------------------------------------------------------------------
-- Extensions. Supabase keeps extensions in the "extensions" schema; pg_cron
-- manages its own "cron" schema. pgtap is created only inside test transactions.
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Default privileges: nothing new is reachable until a migration grants it.
-- Supabase's defaults let anon, authenticated and service_role use every new
-- table, sequence and function that postgres creates in public; every
-- function is also executable by PUBLIC. We remove all of that.
-- ---------------------------------------------------------------------------
alter default privileges for role postgres revoke execute on functions from public;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- private: helpers, SECURITY DEFINER functions and admin-only tables. Never in
-- the Data API's exposed schemas (supabase/config.jsonc api.schemas). Signed-in
-- users need USAGE so RLS policies can call helpers they are granted EXECUTE on;
-- no table here is ever granted to them.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Shared trigger: every table has created_at and updated_at timestamptz not
-- null. Attach to each table with:
--   create trigger set_updated_at before update on public.<table>
--     for each row execute function private.set_updated_at();
-- created_at cannot be changed after insert.
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end
$$;

revoke execute on function private.set_updated_at() from public;

comment on function private.set_updated_at() is
  'Shared BEFORE UPDATE trigger: keeps created_at and sets updated_at = now().';
