-- MFA in the database (task 1.15): once a user has a verified factor, their rows need AAL2.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(17);

create function pg_temp.act_as(p_user uuid, p_aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('cccccccc-0000-4000-8000-000000000001', 'mfa@example.test',
   jsonb_build_object('residence_country', 'UZ', 'terms_accepted', true, 'birth_month',
     to_char(current_date - interval '30 years', 'YYYY-MM'))),
  ('cccccccc-0000-4000-8000-000000000002', 'plain@example.test',
   jsonb_build_object('residence_country', 'UZ', 'terms_accepted', true, 'birth_month',
     to_char(current_date - interval '30 years', 'YYYY-MM')));
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('cccccccc-0000-4000-8000-0000000000f1', 'cccccccc-0000-4000-8000-000000000001',
        'Phone', 'totp', 'verified', now(), now()),
       ('cccccccc-0000-4000-8000-0000000000f2', 'cccccccc-0000-4000-8000-000000000002',
        'Unfinished', 'totp', 'unverified', now(), now());

-- The helpers read the forged claims
select null from pg_temp.act_as('cccccccc-0000-4000-8000-000000000001', 'aal1');
select ok(not private.is_aal2(), 'an aal1 claim is not aal2');
select ok(not private.mfa_satisfied(), 'a user with a verified factor is not satisfied at aal1');

-- At aal1, the MFA user's own rows are closed
select is_empty($$select 1 from public.profiles$$, 'aal1: profile hidden');
select is_empty($$select 1 from public.account_state$$, 'aal1: account state hidden');
select is_empty($$select 1 from public.user_settings$$, 'aal1: settings hidden');
select is_empty($$select 1 from public.current_consents$$, 'aal1: consents hidden');
select is_empty($$update public.profiles set display_name = 'Changed' returning 1$$, 'aal1: profile cannot be changed');
select throws_ok($$select public.record_consent('marketing', true)$$, '42501', null,
  'aal1: consent cannot be recorded');
reset role;

-- At aal2 everything opens again
select null from pg_temp.act_as('cccccccc-0000-4000-8000-000000000001', 'aal2');
select ok(private.mfa_satisfied(), 'aal2 satisfies the rule');
select is((select display_name from public.profiles), 'Learner', 'aal2: profile visible');
select isnt_empty($$update public.user_settings set theme = 'dark' returning 1$$, 'aal2: settings can change');
select lives_ok($$select public.record_consent('marketing', true)$$, 'aal2: consent can be recorded');
reset role;

-- Users without a verified factor are unaffected at aal1
select null from pg_temp.act_as('cccccccc-0000-4000-8000-000000000002', 'aal1');
select ok(private.mfa_satisfied(), 'an unverified factor does not raise the bar');
select isnt_empty($$select 1 from public.profiles$$, 'aal1 without MFA: profile visible');
reset role;

-- Coverage: every public table with a user column carries the restrictive MFA policy
select is(
  array(
    select distinct c.relname::text
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relkind = 'r'
       and (a.attname in ('user_id', 'actor_id')
            or exists (select 1 from pg_constraint k
                        where k.conrelid = c.oid and k.contype = 'f'
                          and k.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)))
       and not exists (select 1 from pg_policy p
                        where p.polrelid = c.oid and not p.polpermissive
                          and pg_get_expr(p.polqual, p.polrelid) like '%mfa_satisfied%')
     order by 1),
  array[]::text[],
  'every table holding user data (a user column or a link to a person) has the restrictive MFA policy');
select ok(not has_function_privilege('anon', 'private.mfa_satisfied()', 'execute'),
  'signed-out visitors cannot call the MFA check');
select ok((select prosecdef from pg_proc where oid = 'private.mfa_satisfied()'::regprocedure),
  'the MFA check runs as definer, so it can read auth.mfa_factors');

select * from finish();
rollback;
