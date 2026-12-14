-- profiles, account_state, user_settings, consent_records (task 1.11).
-- Done when: a user reads only their own rows.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(33);

-- Two eligible users, created the way Supabase Auth creates them (the seed's placeholder UZ
-- rule applies; eligibility itself is tested in 004).
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'a@example.test',
   '{"display_name": "  Aziza K.  ", "ui_locale": "uz", "residence_country": "UZ", "birth_month": "1990-05"}'),
  ('22222222-2222-4222-8222-222222222222', 'b@example.test',
   '{"ui_locale": "xx", "residence_country": "UZ", "birth_month": "1991-07"}');

create temp table ids as
select '11111111-1111-4111-8111-111111111111'::uuid as a,
       '22222222-2222-4222-8222-222222222222'::uuid as b;
grant select on ids to authenticated, anon;

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------------------------------------------------------------------------
-- The new-user trigger
-- ---------------------------------------------------------------------------
select is((select display_name from public.profiles where id = (select a from ids)), 'Aziza K.',
  'the profile takes the trimmed name from sign-up metadata');
select is((select ui_locale from public.user_settings where user_id = (select a from ids)), 'uz',
  'settings take a supported interface locale from sign-up metadata');
select is((select display_name from public.profiles where id = (select b from ids)), 'Learner',
  'without a name the profile gets a neutral default, never the email');
select is((select ui_locale from public.user_settings where user_id = (select b from ids)), 'en',
  'an unsupported locale falls back to English');
select is((select onboarding_step from public.account_state where user_id = (select b from ids)), 'locale',
  'account_state starts at the first onboarding step');

-- B records a consent so A has someone else's row to (not) see.
select null from pg_temp.act_as((select b from ids));
select lives_ok($$select public.record_consent('terms', true)$$, 'a user can record consent');
reset role;

-- ---------------------------------------------------------------------------
-- A user reads only their own rows (done-when for task 1.11)
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as((select a from ids));
select is(array(select id from public.profiles), array[(select a from ids)], 'profiles: only self');
select is(array(select user_id from public.account_state), array[(select a from ids)], 'account_state: only self');
select is(array(select user_id from public.user_settings), array[(select a from ids)], 'user_settings: only self');
select is_empty('select 1 from public.consent_records', 'consent_records: nothing of anyone else');
select is_empty('select 1 from public.current_consents', 'current_consents: nothing of anyone else');

-- ---------------------------------------------------------------------------
-- Consent is append-only and server-stamped (R1)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.consent_records (user_id, purpose, policy_version, granted)
    values ((select a from ids), 'terms', 'fake', true)$$,
  '42501', null, 'consent cannot be inserted directly');
select is((public.record_consent('terms', true)).user_id, (select a from ids),
  'record_consent stamps the caller as the subject');
select is((select policy_version from public.consent_records where purpose = 'terms'), '2026-12-14-draft',
  'record_consent stamps the current policy version');
do $$ begin
  perform public.record_consent('marketing', true);
  perform public.record_consent('marketing', false);
end $$;
select is((select granted from public.current_consents where purpose = 'marketing'), false,
  'withdrawal is a new row and wins as the latest');
select is((select count(*)::int from public.consent_records where purpose = 'marketing'), 2,
  'withdrawal keeps the earlier grant in history');
select throws_ok($$select public.record_consent('newsletter', true)$$, '22023', null,
  'an unknown purpose is refused');
select throws_ok($$update public.consent_records set granted = false$$, '42501', null,
  'the owner cannot update consent');
select throws_ok($$delete from public.consent_records$$, '42501', null,
  'the owner cannot delete consent');
reset role;
select throws_ok($$update public.consent_records set granted = false$$, '42501', null,
  'even the table owner cannot update consent');
select throws_ok($$delete from public.consent_records$$, '42501', null,
  'even the table owner cannot delete consent');

-- ---------------------------------------------------------------------------
-- What a user may change
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as((select a from ids));
update public.profiles set display_name = 'Aziza' where id = (select a from ids);
update public.profiles set display_name = 'Hacked' where id = (select b from ids);
reset role;
select is((select display_name from public.profiles where id = (select a from ids)), 'Aziza',
  'a user can rename themselves');
select is((select display_name from public.profiles where id = (select b from ids)), 'Learner',
  'a user cannot rename someone else');

select null from pg_temp.act_as((select a from ids));
select throws_ok($$update public.profiles set id = gen_random_uuid()$$, '42501', null,
  'profile ids cannot be changed');
select throws_ok($$update public.profiles set avatar_path = 'someone-else/a.png'$$, '23514', null,
  'avatars must live under the user''s own folder');
select throws_ok($$update public.account_state set onboarding_step = 'completed'$$, '42501', null,
  'account_state cannot be written directly');
select throws_ok($$update public.user_settings set timezone = 'Mars/Olympus'$$, '22023', null,
  'an unknown time zone is refused');
select lives_ok($$update public.user_settings set timezone = 'Asia/Tashkent', theme = 'dark'$$,
  'a user can change their own settings');
select throws_ok($$update public.user_settings set share_external_assessments = true$$, '42501', null,
  'assessment sharing is not user-editable yet');
select throws_ok(
  $$insert into public.user_settings (user_id) values ((select b from ids))$$,
  '42501', null, 'a user cannot create settings for someone else');
reset role;

-- ---------------------------------------------------------------------------
-- Signed-out visitors see nothing
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$select 1 from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok($$select public.record_consent('terms', true)$$, '42501', null,
  'anon cannot record consent');
reset role;

-- ---------------------------------------------------------------------------
-- Deleting the auth user removes personal rows; consent history stays for pseudonymisation
-- ---------------------------------------------------------------------------
delete from auth.users where id = (select b from ids);
select is(
  (select count(*)::int from public.profiles where id = (select b from ids))
  + (select count(*)::int from public.user_settings where user_id = (select b from ids))
  + (select count(*)::int from public.account_state where user_id = (select b from ids)),
  0, 'profile, settings and account_state go with the auth user');

select * from finish();
rollback;
