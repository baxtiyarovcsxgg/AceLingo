-- Security invariants for every migration (task 1.9). Runs in CI after `supabase db reset`.
--
-- Part 1 checks the real schema. Part 2 creates one bad object per rule and proves each
-- check catches it, so a check that silently stops working fails the build too.
-- Everything runs in one transaction that is rolled back.
--
-- When a later task adds a SECURITY DEFINER function, add it to `expected_definers` below
-- with its exact grants. An unexpected definer function, or a changed grant, fails CI.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(30);

-- ---------------------------------------------------------------------------
-- Checks, as temporary views so Part 2 can reuse them.
-- ---------------------------------------------------------------------------

-- anon_readable: the only tables signed-out visitors may read (ADR 0014), and only with
-- SELECT through a FOR SELECT policy. Adding a table here is a reviewed decision.
create temp table anon_readable (name text primary key);
insert into anon_readable values
  ('age_rules'), ('language_frameworks'), ('language_level_coverage'), ('languages'),
  ('proficiency_frameworks'), ('proficiency_levels'), ('ui_locales');

-- Functions that belong to an extension are not ours to police.
create temp view our_functions as
select p.oid, p.oid::regprocedure::text as signature, n.nspname as schema, p.prosecdef,
       p.proconfig, p.proacl, p.proowner
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname in ('public', 'private')
   and not exists (select 1 from pg_depend d
                    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e');

create temp view our_relations as
select c.oid, c.oid::regclass::text as name, n.nspname as schema, c.relkind, c.relrowsecurity,
       c.reloptions
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'private')
   and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and not exists (select 1 from pg_depend d
                    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e');

-- 1. Every table in public has row level security enabled.
create temp view check_rls_missing as
select name from our_relations
 where schema = 'public' and relkind in ('r', 'p') and not relrowsecurity;

-- 2. No policy applies to PUBLIC (a policy without TO). A policy applies to anon only if it
--    is a FOR SELECT policy on an anon_readable table.
create temp view check_anon_policies as
select format('%I.%I: %s', schemaname, tablename, policyname) as name
  from pg_policies
 where schemaname in ('public', 'private')
   and (roles && array['public']::name[]
     or (roles && array['anon']::name[]
         and not (schemaname = 'public' and cmd = 'SELECT'
                  and tablename in (select name from anon_readable))));

-- 3. anon can only SELECT, and only from anon_readable tables.
create temp view check_anon_table_grants as
select name from our_relations
 where has_table_privilege('anon', oid, 'insert, update, delete, truncate, references, trigger')
    or has_any_column_privilege('anon', oid, 'insert, update, references')
    or ((has_table_privilege('anon', oid, 'select') or has_any_column_privilege('anon', oid, 'select'))
        and not (schema = 'public' and relkind in ('r', 'p') and name in (select name from anon_readable)));

-- 4. Nothing in private is readable or writable by signed-in users or the Data API roles.
create temp view check_private_table_grants as
select format('%s (%s)', r.name, role) as name
  from our_relations r
 cross join unnest(array['anon', 'authenticated', 'service_role']) as role
 where r.schema = 'private'
   and (has_table_privilege(role, r.oid, 'select, insert, update, delete, truncate, references, trigger')
     or has_any_column_privilege(role, r.oid, 'select, insert, update, references'));

-- 5. Views run with the caller's rights, so the caller's RLS applies. Materialized views
--    cannot have RLS at all, so none may live in public.
create temp view check_unsafe_views as
select name from our_relations
 where schema = 'public'
   and (relkind = 'm'
     or (relkind = 'v' and not coalesce(reloptions @> array['security_invoker=true'], false)
                       and not coalesce(reloptions @> array['security_invoker=on'], false)));

-- 6. No function of ours is executable by PUBLIC (which includes anon) or by anon.
create temp view check_public_functions as
select f.signature as name
  from our_functions f
 where has_function_privilege('anon', f.oid, 'execute')
    or exists (select 1 from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
                where a.grantee = 0 and a.privilege_type = 'EXECUTE');

-- 7. Every SECURITY DEFINER function pins search_path to empty.
create temp view check_definer_search_path as
select signature as name from our_functions
 where prosecdef and not coalesce(proconfig @> array['search_path=""'], false);

-- 8. The full list of SECURITY DEFINER functions and who may execute them.
create temp view definer_inventory as
select f.signature || ' -> ' || coalesce(
         (select string_agg(distinct a.grantee::regrole::text, ',' order by a.grantee::regrole::text)
            from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
           where a.privilege_type = 'EXECUTE' and a.grantee <> f.proowner),
         '(owner only)') as name
  from our_functions f
 where f.prosecdef;

-- 9. Every table in public has created_at and updated_at (timestamptz not null) and the
--    shared set_updated_at trigger.
create temp view check_timestamps as
select r.name
  from our_relations r
 where r.schema = 'public' and r.relkind in ('r', 'p')
   and (
     not exists (select 1 from pg_attribute a
                  where a.attrelid = r.oid and a.attname = 'created_at' and not a.attisdropped
                    and a.atttypid = 'timestamptz'::regtype and a.attnotnull and a.atthasdef)
     or not exists (select 1 from pg_attribute a
                     where a.attrelid = r.oid and a.attname = 'updated_at' and not a.attisdropped
                       and a.atttypid = 'timestamptz'::regtype and a.attnotnull and a.atthasdef)
     or not exists (select 1 from pg_trigger t
                     where t.tgrelid = r.oid and not t.tgisinternal
                       and t.tgfoid = 'private.set_updated_at()'::regprocedure
                       -- BEFORE (2) | UPDATE (16) | ROW (1)
                       and t.tgtype & (1 | 2 | 16) = (1 | 2 | 16))
   );

-- 10. Every foreign key in public or private has an index whose leading columns are the
--     referencing columns.
create temp view check_unindexed_fks as
select format('%s.%s', c.conrelid::regclass, c.conname) as name
  from pg_constraint c
  join pg_namespace n on n.oid = c.connamespace
 where c.contype = 'f' and n.nspname in ('public', 'private')
   and not exists (
     select 1 from pg_index i
      where i.indrelid = c.conrelid
        and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
        and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] <@ c.conkey);

-- 11. Nobody may act as acelingo_purger (created in task 1.22; the check is ready now).
create temp view check_purger_members as
select m.member::regrole::text as name
  from pg_auth_members m
  join pg_roles r on r.oid = m.roleid
 where r.rolname = 'acelingo_purger';

-- 12. anon has no way into the private schema.
create temp view check_private_schema_usage as
select role as name
  from unnest(array['anon', 'public']) as role
 where role = 'anon' and has_schema_privilege('anon', 'private', 'usage')
    or role = 'public' and exists (
      select 1 from pg_namespace n, aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
       where n.nspname = 'private' and a.grantee = 0);

-- ---------------------------------------------------------------------------
-- Part 1: the real schema.
-- ---------------------------------------------------------------------------

select is_empty('select name from check_rls_missing', 'every table in public has RLS enabled');
select is_empty('select name from check_anon_policies', 'no RLS policy applies to PUBLIC, or to anon beyond reading catalogs');
select is_empty('select name from check_anon_table_grants', 'anon can only read the reviewed catalog tables');
select is_empty('select name from check_private_table_grants', 'no API role can touch tables in private');
select is_empty('select name from check_unsafe_views', 'every view in public is security_invoker');
select is_empty('select name from check_public_functions', 'no function is executable by PUBLIC or anon');
select is_empty('select name from check_definer_search_path', 'every SECURITY DEFINER function pins search_path');
select is(
  array(select name from definer_inventory order by name),
  -- expected_definers: one entry per SECURITY DEFINER function, '<signature> -> <grantees>'.
  array[
    'accept_invitation(text) -> authenticated',             -- section 7 RPC (task 1.17)
    'add_learner_language(text,text,uuid) -> authenticated', -- onboarding (task 1.19)
    'attest_student(uuid,text,text,text) -> authenticated', -- U4 attestation (task 1.17)
    'cancel_account_deletion() -> authenticated',          -- section 8 deletion (task 1.22)
    'change_member_role(uuid,org_role) -> authenticated',   -- section 7 RPC (task 1.17)
    'choose_onboarding_intent(text) -> authenticated',     -- onboarding (task 1.19)
    'complete_data_export(uuid) -> authenticated',         -- section 8 export (task 1.22)
    'complete_eligibility(text,date,boolean,text) -> authenticated', -- T5 eligibility step (tasks 1.12, 1.14, 1.17)
    'create_organization(text,text,org_type,text) -> authenticated',  -- section 7 RPC (task 1.16)
    'ensure_personal_organization() -> authenticated',     -- section 7 RPC (task 1.16)
    'fail_data_export(uuid) -> authenticated',             -- section 8 export (task 1.22)
    'invite_member(uuid,text,org_role,integer) -> authenticated', -- section 7 RPC (task 1.17)
    'leave_organization(uuid) -> authenticated',           -- section 7 RPC (task 1.17)
    'private.audit_classroom() -> (owner only)',           -- trigger on classrooms (task 1.18)
    'private.before_user_created(jsonb) -> supabase_auth_admin', -- T5 auth hook (task 1.12)
    'private.can_see_profile(uuid) -> authenticated',      -- R2 profile visibility (task 1.18)
    'private.can_teach_student(uuid,uuid) -> authenticated', -- R3 teacher access (task 1.18)
    'private.classroom_role(uuid,uuid) -> authenticated',  -- R3 classroom access (task 1.18)
    'private.handle_new_user() -> (owner only)',          -- trigger on auth.users (task 1.11)
    'private.is_active_member(uuid,uuid,org_role[]) -> authenticated',  -- RLS helper (task 1.16)
    'private.is_platform_admin() -> authenticated',       -- RLS helper (task 1.16)
    'private.mfa_satisfied() -> authenticated',            -- MFA rule in RLS (task 1.15)
    'purge_claim_account(uuid) -> service_role',           -- automated purge worker (ADR 0028)
    'purge_claimed_account(uuid) -> service_role',         -- automated purge worker (ADR 0028)
    'purge_due_accounts(integer) -> service_role',         -- automated purge worker (ADR 0028)
    'purge_ledger_status(uuid[]) -> service_role',         -- automated purge worker (ADR 0028)
    'record_consent(text,boolean) -> authenticated',      -- R1 (task 1.11)
    'request_account_deletion() -> authenticated',         -- section 8 deletion (task 1.22)
    'request_data_export() -> authenticated',              -- section 8 export (task 1.22)
    'revoke_attestation(uuid) -> authenticated',           -- U4 attestation (task 1.17)
    'revoke_invitation(uuid) -> authenticated',            -- section 7 RPC (task 1.17)
    'revoke_membership(uuid) -> authenticated',            -- section 7 RPC (task 1.17)
    'set_classroom_member(uuid,uuid,text,boolean) -> authenticated', -- section 7 RPC (task 1.18)
    'set_learner_language_status(uuid,text) -> authenticated', -- S3 language status (task 1.21)
    'set_onboarding_step(text) -> authenticated',          -- onboarding (task 1.19)
    'set_primary_language(uuid) -> authenticated',         -- primary language (task 1.21)
    'set_self_level(uuid,uuid) -> authenticated',          -- R6 level history (task 1.19)
    'tidy_export_files(integer) -> service_role',          -- nightly tidy job (ADR 0029)
    'tidy_records() -> service_role'                       -- nightly tidy job (ADR 0029)
  ]::text[],
  'SECURITY DEFINER functions and their grants match the reviewed list'
);
select is_empty('select name from check_timestamps', 'every table has created_at, updated_at and set_updated_at');
select is_empty('select name from check_unindexed_fks', 'every foreign key is indexed');
select is_empty('select name from check_purger_members', 'no role is a member of acelingo_purger');
select is_empty('select name from check_private_schema_usage', 'anon has no usage on schema private');
select is(
  (select array_agg(nspname::text order by nspname) from pg_namespace
    where nspname in ('private', 'public', 'extensions', 'cron')),
  array['cron', 'extensions', 'private', 'public'],
  'foundation schemas exist'
);
select ok(
  (select bool_and(exists (select 1 from pg_extension where extname = e)) from unnest(array['pgcrypto', 'citext', 'pg_cron']) e),
  'pgcrypto, citext and pg_cron are installed'
);

-- ---------------------------------------------------------------------------
-- Part 2: each check catches a deliberate violation. Objects are created by postgres,
-- the role migrations run as, so this also proves the default privileges.
-- ---------------------------------------------------------------------------

create table public.ci_probe (id int primary key);

select is(array(select name from check_rls_missing), array['ci_probe'], 'a table without RLS is caught');
select is(array(select name from check_timestamps), array['ci_probe'], 'a table without timestamps and trigger is caught');
select ok(
  not has_table_privilege('anon', 'public.ci_probe', 'select')
    and not has_table_privilege('authenticated', 'public.ci_probe', 'select')
    and not has_table_privilege('service_role', 'public.ci_probe', 'select'),
  'a new table is not granted to any API role by default'
);

alter table public.ci_probe enable row level security;
create policy ci_probe_open on public.ci_probe for select using (true);
select is(array(select name from check_anon_policies), array['public.ci_probe: ci_probe_open'],
  'a policy without TO (so PUBLIC, including anon) is caught');
drop policy ci_probe_open on public.ci_probe;
create policy ci_probe_anon on public.ci_probe for select to anon using (true);
select is(array(select name from check_anon_policies), array['public.ci_probe: ci_probe_anon'],
  'a policy for anon is caught');
drop policy ci_probe_anon on public.ci_probe;

grant insert on public.languages to anon;
select is(array(select name from check_anon_table_grants), array['languages'],
  'anon write access to a catalog table is caught');
revoke insert on public.languages from anon;
create policy ci_probe_catalog_write on public.languages for insert to anon with check (true);
select is(array(select name from check_anon_policies), array['public.languages: ci_probe_catalog_write'],
  'an anon policy other than FOR SELECT on a catalog is caught');
drop policy ci_probe_catalog_write on public.languages;

grant select (id) on public.ci_probe to anon;
select is(array(select name from check_anon_table_grants), array['ci_probe'], 'a column grant to anon is caught');
revoke all on public.ci_probe from anon;

create table private.ci_probe_secret (id int);
grant select on private.ci_probe_secret to authenticated;
select is(array(select name from check_private_table_grants), array['private.ci_probe_secret (authenticated)'],
  'a private table granted to authenticated is caught');

create view public.ci_probe_view as select id from public.ci_probe;
select is(array(select name from check_unsafe_views), array['ci_probe_view'], 'a view without security_invoker is caught');
alter view public.ci_probe_view set (security_invoker = true);
select is_empty('select name from check_unsafe_views', 'a security_invoker view passes');

create function public.ci_probe_fn() returns int language sql security definer as 'select 1';
select is(array(select name from check_definer_search_path), array['ci_probe_fn()'],
  'a definer function without search_path is caught');
select is(array(select name from definer_inventory where name like 'ci_probe%'), array['ci_probe_fn() -> (owner only)'],
  'a new definer function appears in the inventory and is not executable by default');
select is_empty('select name from check_public_functions', 'a new function is not executable by PUBLIC by default');
grant execute on function public.ci_probe_fn() to public;
select is(array(select name from check_public_functions), array['ci_probe_fn()'],
  'a function executable by PUBLIC is caught');

create table public.ci_probe_child (id int, parent_id int references public.ci_probe (id));
select is(array(select name from check_unindexed_fks), array['ci_probe_child.ci_probe_child_parent_id_fkey'],
  'an unindexed foreign key is caught');

select * from finish();
rollback;
