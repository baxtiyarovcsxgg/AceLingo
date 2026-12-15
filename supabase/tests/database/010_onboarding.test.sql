-- Learner languages, level history and onboarding (task 1.19; architecture R6, S3).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(58);

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.adult(p_id uuid, p_name text) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values (p_id, p_name || '@example.test', now(),
    jsonb_build_object('display_name', p_name, 'residence_country', 'UZ', 'terms_accepted', true,
                       'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));
$$;
create function pg_temp.lvl(p_framework text, p_code text) returns uuid language sql stable as $$
  select id from public.proficiency_levels where framework_code = p_framework and code = p_code $$;
grant execute on function pg_temp.lvl(text, text) to authenticated;
create function pg_temp.step(p_user uuid) returns text language sql stable as $$
  select onboarding_step || ':' || coalesce(onboarding_intent, '-') from public.account_state where user_id = p_user $$;

-- Personas: 1 learner, 2 tutor, 3 school founder, 4 teacher, 5 stranger, 6 pending (Google)
select pg_temp.adult('abababab-0000-4000-8000-000000000001', 'learner');
select pg_temp.adult('abababab-0000-4000-8000-000000000002', 'tutor');
select pg_temp.adult('abababab-0000-4000-8000-000000000003', 'founder');
select pg_temp.adult('abababab-0000-4000-8000-000000000004', 'teacher');
select pg_temp.adult('abababab-0000-4000-8000-000000000005', 'stranger');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('abababab-0000-4000-8000-000000000006', 'pending@example.test', now(), '{"display_name": "pending"}');
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select is(pg_temp.step('abababab-0000-4000-8000-000000000001'), 'locale:-', 'a new account starts at the locale step');

-- ---------------------------------------------------------------------------
-- Learner path
-- ---------------------------------------------------------------------------
select pg_temp.act_as('abababab-0000-4000-8000-000000000001');
select throws_ok($$select public.set_onboarding_step('profile')$$, '22023', 'step_skipped',
  'a step cannot be skipped');
select is(public.set_onboarding_step('intent'), 'intent', 'locale -> intent');
select throws_ok($$select public.set_onboarding_step('profile')$$, '22023', 'step_not_ready',
  'the profile step needs an intent');
select throws_ok($$select public.choose_onboarding_intent('play')$$, '22023', 'invalid_intent',
  'only known intents are accepted');
select lives_ok($$select public.choose_onboarding_intent('learn')$$, 'choosing an intent moves to the profile step');
reset role;
select is(pg_temp.step('abababab-0000-4000-8000-000000000001'), 'profile:learn', 'the intent and step are stored');
select pg_temp.act_as('abababab-0000-4000-8000-000000000001');
select is(public.set_onboarding_step('role_setup'), 'role_setup', 'profile -> role_setup');
select throws_ok($$select public.set_onboarding_step('completed')$$, '22023', 'step_not_ready',
  'a learner cannot finish without a language');
select throws_ok($$select public.add_learner_language('xx')$$, '22023', 'language_not_available',
  'unknown languages are refused');
select throws_ok($$select public.add_learner_language('ja', 'topik')$$, '22023', 'framework_not_available',
  'a Japanese learner cannot use TOPIK');
select throws_ok($$select public.add_learner_language('ja', null, pg_temp.lvl('cefr', 'A1'))$$, '22023', 'invalid_level',
  'a level must come from the language''s framework');
insert into ids values ('ja', public.add_learner_language('ja', null, pg_temp.lvl('jlpt', 'N4')));
select is((select framework_code || ':' || is_primary::text || ':' || (self_level_id = pg_temp.lvl('jlpt', 'N4'))::text
             from public.learner_languages where id = (select id from ids where name = 'ja')),
  'jlpt:true:true', 'the default framework is used; the first language is primary; the level is current');
select is((select string_agg(kind || ':' || framework_code, ',') from public.learner_level_events
            where learner_language_id = (select id from ids where name = 'ja')),
  'self_assessed:jlpt', 'the self-assessed level is recorded in the history');
insert into ids values ('es', public.add_learner_language('es'));
select is((select is_primary from public.learner_languages where id = (select id from ids where name = 'es')), false,
  'a second language is not primary');
select lives_ok($$select public.set_self_level((select id from ids where name = 'es'), pg_temp.lvl('cefr', 'B1'))$$,
  'the learner sets a level later');
select lives_ok($$select public.set_self_level((select id from ids where name = 'es'), pg_temp.lvl('cefr', 'B2'))$$,
  'and changes it');
select is((select count(*)::int from public.learner_level_events where learner_language_id = (select id from ids where name = 'es')),
  2, 'every level change is kept');
select is(public.set_onboarding_step('completed'), 'completed', 'with a language the learner finishes');
select throws_ok($$select public.set_onboarding_step('role_setup')$$, '22023', 'onboarding_completed',
  'a finished onboarding stays finished');
select throws_ok($$select public.choose_onboarding_intent('teach')$$, '22023', 'onboarding_completed',
  'the intent cannot change after finishing');

-- Direct writes
select throws_ok($$insert into public.learner_languages (user_id, language_code, framework_code)
                   values (auth.uid(), 'de', 'cefr')$$, '42501', null, 'languages are added only through the function');
select throws_ok($$update public.learner_languages set self_level_id = pg_temp.lvl('jlpt', 'N1')
                    where id = (select id from ids where name = 'ja')$$, '42501', null,
  'levels change only through the level functions');
select throws_ok($$delete from public.learner_languages where id = (select id from ids where name = 'es')$$,
  '42501', null, 'languages are never deleted by users');
select throws_ok($$update public.learner_level_events set kind = 'mock_exam'$$, '42501', null,
  'level history cannot be edited');
select throws_ok($$insert into public.learner_level_events (learner_language_id, user_id, framework_code, level_id, kind)
                   values ((select id from ids where name = 'ja'), auth.uid(), 'jlpt', pg_temp.lvl('jlpt', 'N1'), 'mock_exam')$$,
  '42501', null, 'level history cannot be written directly');
-- Since task 1.21 status changes go through set_learner_language_status (test 011).
select throws_ok($$update public.learner_languages set status = 'archived' where id = (select id from ids where name = 'ja')$$,
  '42501', null, 'status is not updated directly');
select lives_ok($$update public.learner_languages set goals = '{"purpose": "travel"}'
                   where id = (select id from ids where name = 'es')$$, 'goals are updated directly');
select lives_ok($$select public.set_learner_language_status((select id from ids where name = 'es'), 'archived')$$,
  'another language can be archived');
select is(public.add_learner_language('es'), (select id from ids where name = 'es'),
  're-adding a language reactivates the same row, so history continues');
select is((select status || ':' || (self_level_id = pg_temp.lvl('cefr', 'B2'))::text from public.learner_languages
            where id = (select id from ids where name = 'es')), 'active:true', 'the level is kept on reactivation');
reset role;
select throws_ok($$delete from public.learner_languages where id = (select id from ids where name = 'es')$$,
  '42501', 'learner_languages is append-only', 'not even the table owner deletes a language outside the purge');

-- Who reads a learner's languages
select pg_temp.act_as('abababab-0000-4000-8000-000000000005');
select is((select count(*)::int from public.learner_languages), 0, 'a stranger reads no one''s languages');
select is((select count(*)::int from public.learner_level_events), 0, 'a stranger reads no one''s level history');
reset role;

insert into public.organizations (id, slug, name, type, country_code)
values ('abababab-0000-4000-8000-0000000000a1', 'onb-school', 'S', 'school', 'UZ');
insert into public.organization_members (org_id, user_id, role) values
  ('abababab-0000-4000-8000-0000000000a1', 'abababab-0000-4000-8000-000000000003', 'institution_admin'),
  ('abababab-0000-4000-8000-0000000000a1', 'abababab-0000-4000-8000-000000000004', 'teacher'),
  ('abababab-0000-4000-8000-0000000000a1', 'abababab-0000-4000-8000-000000000001', 'student');
insert into public.classrooms (id, org_id, name, language_code)
values ('abababab-0000-4000-8000-0000000000c1', 'abababab-0000-4000-8000-0000000000a1', 'Japanese', 'ja');
insert into public.classroom_members (classroom_id, org_id, user_id, role) values
  ('abababab-0000-4000-8000-0000000000c1', 'abababab-0000-4000-8000-0000000000a1', 'abababab-0000-4000-8000-000000000004', 'teacher'),
  ('abababab-0000-4000-8000-0000000000c1', 'abababab-0000-4000-8000-0000000000a1', 'abababab-0000-4000-8000-000000000001', 'student');

select pg_temp.act_as('abababab-0000-4000-8000-000000000004');
select is((select count(*)::int from public.learner_languages), 2, 'the student''s teacher reads their languages');
select is((select count(*)::int from public.learner_level_events), 3, 'and their level history');
select throws_ok($$select public.set_self_level((select id from ids where name = 'ja'), pg_temp.lvl('jlpt', 'N1'))$$,
  '42501', 'not_found', 'a teacher cannot set the student''s own level');
reset role;
update public.organization_members set status = 'revoked', revoked_at = now()
 where user_id = 'abababab-0000-4000-8000-000000000001';
select pg_temp.act_as('abababab-0000-4000-8000-000000000004');
select is((select count(*)::int from public.learner_languages), 0, 'after the student is revoked the teacher reads nothing (R3)');
reset role;
select is((select count(*)::int from public.learner_languages where user_id = 'abababab-0000-4000-8000-000000000001'), 2,
  'the student keeps their languages after leaving the school');

-- ---------------------------------------------------------------------------
-- Teacher and school paths
-- ---------------------------------------------------------------------------
select pg_temp.act_as('abababab-0000-4000-8000-000000000002');
select is(public.set_onboarding_step('intent'), 'intent', 'tutor: locale -> intent');
select lives_ok($$select public.choose_onboarding_intent('teach')$$, 'tutor chooses to teach on their own');
select is(public.set_onboarding_step('role_setup'), 'role_setup', 'tutor: profile -> role_setup');
select is(public.set_onboarding_step('locale'), 'locale', 'going back to an earlier step is allowed');
select is(public.set_onboarding_step('intent'), 'intent', 'and forward again');
select throws_ok($$select public.set_onboarding_step('role_setup')$$, '22023', 'step_skipped',
  'forward moves one step at a time');
select lives_ok($$select public.choose_onboarding_intent('teach')$$, 'the intent can be chosen again before finishing');
select is(public.set_onboarding_step('role_setup'), 'role_setup', 'tutor reaches role_setup again');
select throws_ok($$select public.set_onboarding_step('completed')$$, '22023', 'step_not_ready',
  'a tutor finishes only with a personal organization');
select lives_ok($$select public.ensure_personal_organization()$$, 'the personal organization is created');
select is(public.set_onboarding_step('completed'), 'completed', 'then the tutor finishes');
reset role;

select pg_temp.act_as('abababab-0000-4000-8000-000000000005');
select lives_ok($$select public.set_onboarding_step('intent'), public.choose_onboarding_intent('school'),
                         public.set_onboarding_step('role_setup')$$, 'founder path up to role_setup');
select lives_ok($$select public.ensure_personal_organization()$$, 'a personal organization alone ...');
select throws_ok($$select public.set_onboarding_step('completed')$$, '22023', 'step_not_ready',
  '... does not finish the school path');
select lives_ok($$select public.create_organization('New School', 'new-school-onb', 'language_school', 'UZ')$$,
  'the founder creates a school');
select is(public.set_onboarding_step('completed'), 'completed', 'then the founder finishes');
reset role;

-- Pending accounts
select pg_temp.act_as('abababab-0000-4000-8000-000000000006');
select throws_ok($$select public.add_learner_language('en')$$, '42501', 'not_eligible',
  'an account that has not passed the age gate cannot add languages');
select throws_ok($$select public.set_onboarding_step('intent')$$, '42501', 'not_eligible',
  'nor move through onboarding');
reset role;

select ok(not has_function_privilege('anon', 'public.add_learner_language(text,text,uuid)', 'execute')
          and not has_function_privilege('anon', 'public.set_onboarding_step(text)', 'execute'),
  'signed-out visitors cannot call the onboarding functions');

select * from finish();
rollback;
