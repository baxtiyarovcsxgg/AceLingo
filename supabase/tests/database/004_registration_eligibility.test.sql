-- Age rules and the registration gate (task 1.12; architecture S4, T5).
-- The seed loads a placeholder UZ rule (consent age 16) and marks this database as local.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(30);

create function pg_temp.months_ago(p_years int, p_months int default 0) returns text
language sql as $$
  select to_char(date_trunc('month', current_date) - make_interval(years => p_years, months => p_months), 'YYYY-MM')
$$;

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------------------------------------------------------------------------
-- registration_allowed
-- ---------------------------------------------------------------------------
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(30), 'YYYY-MM')), 'ok',
  'an adult in a reviewed country may register');
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(12), 'YYYY-MM')), 'below_consent_age',
  'a 12-year-old may not self-register');
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(16, 1), 'YYYY-MM')), 'ok',
  'someone whose 16th birthday month has passed may register');
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(16), 'YYYY-MM')),
  case when current_date = (date_trunc('month', current_date) + interval '1 month - 1 day')::date
       then 'ok' else 'below_consent_age' end,
  'someone turning 16 this month counts as 16 only on the month''s last day');
select is(private.registration_allowed('FR', to_date(pg_temp.months_ago(40), 'YYYY-MM')), 'country_not_reviewed',
  'a country without a reviewed rule is closed at any age');
select is(private.registration_allowed('UZ', (date_trunc('month', current_date) + interval '1 month')::date),
  'invalid_declaration', 'a birth month in the future is refused');
select is(private.registration_allowed('uz', to_date(pg_temp.months_ago(30), 'YYYY-MM')), 'invalid_declaration',
  'a malformed country code is refused');
select is(private.registration_allowed('UZ', null), 'invalid_declaration', 'a missing birth month is refused');

update public.age_rules set reviewed_at = current_date - 400, next_review_due = current_date - 1
 where country_code = 'UZ';
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(30), 'YYYY-MM')), 'country_not_reviewed',
  'an expired review closes the country');
update public.age_rules set reviewed_at = current_date, next_review_due = current_date + 365
 where country_code = 'UZ';

update private.deployment set environment = 'production';
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(30), 'YYYY-MM')), 'country_not_reviewed',
  'production refuses a placeholder rule');
delete from private.deployment;
select is(private.deployment_environment(), 'production', 'a database without a deployment row is production');
select is(private.registration_allowed('UZ', to_date(pg_temp.months_ago(30), 'YYYY-MM')), 'country_not_reviewed',
  'without a deployment row, placeholder rules are refused');
insert into private.deployment (environment) values ('local');

-- ---------------------------------------------------------------------------
-- The before-user-created hook
-- ---------------------------------------------------------------------------
select is(private.before_user_created(jsonb_build_object('user', jsonb_build_object(
    'app_metadata', '{"provider": "email"}'::jsonb,
    'user_metadata', jsonb_build_object('residence_country', 'UZ', 'birth_month', pg_temp.months_ago(30),
                                        'terms_accepted', true)))),
  '{}'::jsonb, 'the hook lets an eligible email sign-up through');
select is(private.before_user_created(jsonb_build_object('user', jsonb_build_object(
    'app_metadata', '{"provider": "email"}'::jsonb,
    'user_metadata', jsonb_build_object('residence_country', 'UZ', 'birth_month', pg_temp.months_ago(30))))) #>> '{error,message}',
  'registration_refused:terms_not_accepted', 'the hook refuses a sign-up without accepted terms');
select is(private.before_user_created(jsonb_build_object('user', jsonb_build_object(
    'app_metadata', '{"provider": "email"}'::jsonb,
    'user_metadata', jsonb_build_object('residence_country', 'FR', 'birth_month', pg_temp.months_ago(30),
                                        'terms_accepted', true)))) #>> '{error,message}',
  'registration_refused:country_not_reviewed', 'the hook refuses an unreviewed country');
select is(private.before_user_created(jsonb_build_object('user', jsonb_build_object(
    'app_metadata', '{"provider": "email"}'::jsonb,
    'user_metadata', jsonb_build_object('residence_country', 'UZ', 'birth_month', 'not-a-month',
                                        'terms_accepted', true)))) #>> '{error,message}',
  'registration_refused:invalid_declaration', 'the hook refuses a malformed birth month');
select is(private.before_user_created('{"user": {"app_metadata": {"provider": "google"}}}'::jsonb), '{}'::jsonb,
  'OAuth sign-ups pass the hook and declare on the eligibility step');
select ok(has_function_privilege('supabase_auth_admin', 'private.before_user_created(jsonb)', 'execute')
          and not has_function_privilege('authenticated', 'private.before_user_created(jsonb)', 'execute'),
  'only Supabase Auth can call the hook');

-- ---------------------------------------------------------------------------
-- The new-user trigger records the declaration (authoritative check)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'adult@example.test',
   jsonb_build_object('residence_country', 'UZ', 'birth_month', pg_temp.months_ago(30), 'terms_accepted', true)),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'child@example.test',
   jsonb_build_object('residence_country', 'UZ', 'birth_month', pg_temp.months_ago(12), 'terms_accepted', true)),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'oauth@example.test', '{"full_name": "Google User"}'::jsonb);

select is((select eligibility from public.account_state where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'eligible', 'an adult email sign-up is eligible at once');
select is(array(select purpose from public.consent_records
                 where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' order by purpose),
  array['privacy', 'terms'], 'accepting the terms at sign-up records terms and privacy consent');
select is((select eligibility || ':' || eligibility_reason from public.account_state
            where user_id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'rejected:below_consent_age', 'a child who got past the form is still rejected by the database');
select is_empty($$select 1 from public.consent_records where user_id = 'aaaaaaaa-0000-4000-8000-000000000002'$$,
  'a rejected sign-up records no consent');
select is((select eligibility from public.account_state where user_id = 'aaaaaaaa-0000-4000-8000-000000000003'),
  'pending', 'an OAuth sign-up waits for the eligibility step');

-- ---------------------------------------------------------------------------
-- What a pending or rejected account can do
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('aaaaaaaa-0000-4000-8000-000000000003');
select ok(not private.is_eligible(), 'a pending user is not eligible');
select throws_ok($$update public.user_settings set theme = 'dark'$$, '42501', null,
  'a pending user cannot change settings');
select throws_ok($$select public.record_consent('marketing', true)$$, '42501', null,
  'a pending user cannot record consent');
select is(public.complete_eligibility('UZ', (date_trunc('month', current_date) - interval '25 years')::date, true), 'ok',
  'the eligibility step accepts an adult');
select ok(private.is_eligible(), 'the user is eligible after the step');
select throws_ok($$select public.complete_eligibility('UZ', (date_trunc('month', current_date) - interval '40 years')::date, true)$$,
  '42501', null, 'the declaration can be made only once');
reset role;

select throws_ok(
  $$update public.account_state set eligibility = 'eligible', residence_country = null
     where user_id = 'aaaaaaaa-0000-4000-8000-000000000003'$$,
  '23514', null, 'eligibility cannot exist without a declaration');

select * from finish();
rollback;
