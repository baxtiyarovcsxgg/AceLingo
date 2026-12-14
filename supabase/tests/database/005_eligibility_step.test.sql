-- The eligibility step for accounts created by Google sign-in (task 1.14; architecture T5).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(14);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'g-adult@example.test', '{"full_name": "G Adult"}', '{"provider": "google"}'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'g-child@example.test', '{"full_name": "G Child"}', '{"provider": "google"}'),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'g-abroad@example.test', '{"full_name": "G Abroad"}', '{"provider": "google"}');

select is((select display_name from public.profiles where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  'G Adult', 'the Google name becomes the display name');

-- An adult who accepts the terms
select null from pg_temp.act_as('bbbbbbbb-0000-4000-8000-000000000001');
select is(public.complete_eligibility('UZ', (date_trunc('month', current_date) - interval '30 years')::date, false),
  'terms_not_accepted', 'the step refuses without the terms');
select is((select eligibility from public.account_state), 'pending',
  'refusing the terms stores nothing, so the user can still continue');
select is(public.complete_eligibility('UZ', (date_trunc('month', current_date) - interval '30 years')::date, true),
  'ok', 'an adult who accepts the terms is eligible');
select is(array(select purpose from public.current_consents where granted order by purpose),
  array['privacy', 'terms'], 'the step records terms and privacy consent');
select is((select age_basis || ':' || residence_country from public.account_state),
  'self_declared:UZ', 'the declaration is stored as self-declared');
select throws_ok($$select public.complete_eligibility('UZ', '1990-01-01', true)$$, '42501', null,
  'the step cannot be repeated');
select lives_ok($$select public.record_consent('marketing', false)$$,
  'an eligible user can record further consent');
reset role;

-- A child
select null from pg_temp.act_as('bbbbbbbb-0000-4000-8000-000000000002');
select is(public.complete_eligibility('UZ', (date_trunc('month', current_date) - interval '10 years')::date, true),
  'below_consent_age', 'a child is refused');
select is((select eligibility from public.account_state), 'rejected', 'and the account is rejected');
select is_empty($$select 1 from public.consent_records$$, 'a rejected account records no consent');
reset role;

-- A country without reviewed rules, then an invalid declaration
select null from pg_temp.act_as('bbbbbbbb-0000-4000-8000-000000000003');
select is(public.complete_eligibility('UZ', (date_trunc('month', current_date) + interval '1 month')::date, true),
  'invalid_declaration', 'a birth month in the future is refused');
select is((select eligibility from public.account_state), 'pending',
  'an invalid declaration stores nothing');
reset role;

select ok(not has_function_privilege('anon', 'public.complete_eligibility(text,date,boolean,text)', 'execute'),
  'signed-out visitors cannot call the step');

select * from finish();
rollback;
