# 0013. Database foundation: nothing is exposed until granted

- Status: Accepted; anon access to catalogs amended by [0014](0014-public-catalogs.md)
- Date: 2026-12-14

## Context

Supabase's defaults let `anon`, `authenticated` and `service_role` use every new table, sequence
and function that `postgres` creates in `public`, and every new function is executable by
`PUBLIC`. A table is then reachable through the Data API the moment it is created, and only RLS
stands between it and the internet. One forgotten `enable row level security` is a data leak.

## Decision

- Migrations live in `supabase/migrations` and are the only way the schema changes. Local
  development and CI run the Supabase CLI (`pnpm db:start`, `pnpm db:reset`).
- The first migration revokes those defaults. A new table, sequence or function is reachable
  only after its own migration grants it, to named roles. This includes `service_role`: admin
  scripts get explicit grants per table instead of a blanket bypass.
- `supabase/config.jsonc` sets `api.auto_expose_new_tables = false` so local matches.
- Schema `private` holds SECURITY DEFINER helpers and admin-only tables. It is never in
  `api.schemas`. `authenticated` has `USAGE` so policies can call helpers it is granted; no table
  in `private` is granted to any API role.
- Extensions: `pgcrypto`, `citext`, `pg_cron` in the foundation migration; `pgtap` only inside
  test transactions.
- One shared trigger, `private.set_updated_at()`, keeps `created_at` and sets `updated_at` on
  every table.
- `supabase/tests/database/000_security_invariants.test.sql` runs in CI after every reset and
  fails the build when any of these hold: a table in `public` without RLS; a policy that applies
  to `anon` or `PUBLIC` (a policy without `TO`); any `anon` table or column grant; an API role
  with access to a table in `private`; a view in `public` without `security_invoker`, or any
  materialized view there; a function executable by `PUBLIC` or `anon`; a SECURITY DEFINER
  function without `search_path = ''`; a SECURITY DEFINER function or grant not on the reviewed
  list in that file; a table without `created_at`, `updated_at` and the shared trigger; an
  unindexed foreign key; any member of `acelingo_purger`. The same file creates one bad object
  per rule and proves each check catches it.

## Consequences

Every table migration must enable RLS, write policies with an explicit `TO authenticated`, grant
the exact privileges it needs, add the timestamp columns and trigger, and index its foreign keys.
Adding a SECURITY DEFINER function means editing the reviewed list, which makes it visible in
review. Pages that anonymous visitors see (for example the locale list on sign-up) must read
static data or go through a server route, because `anon` has no table access in Phase 1.
