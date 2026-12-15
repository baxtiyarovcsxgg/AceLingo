-- Managing learner languages after onboarding (task 1.21; architecture S3).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(19);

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
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.lang(p_name text) returns uuid language sql stable as $$
  select id from ids where name = p_name $$;
grant execute on function pg_temp.lang(text) to authenticated;
create function pg_temp.state(p_name text) returns text language sql stable as $$
  select status || ':' || is_primary::text from public.learner_languages where id = pg_temp.lang(p_name) $$;
grant execute on function pg_temp.state(text) to authenticated;

select pg_temp.adult('acacacac-0000-4000-8000-000000000001', 'learner');
select pg_temp.adult('acacacac-0000-4000-8000-000000000002', 'stranger');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('acacacac-0000-4000-8000-000000000003', 'pending@example.test', now(), '{"display_name": "pending"}');

select pg_temp.act_as('acacacac-0000-4000-8000-000000000001');
insert into ids values ('ja', public.add_learner_language('ja')), ('es', public.add_learner_language('es'));

-- Status
select throws_ok($$select public.set_learner_language_status(pg_temp.lang('es'), 'deleted')$$,
  '22023', 'invalid_status', 'only known statuses are accepted');
select lives_ok($$select public.set_learner_language_status(pg_temp.lang('es'), 'paused')$$, 'a language is paused');
select is(pg_temp.state('es'), 'paused:false', 'the pause is stored');
select lives_ok($$select public.set_learner_language_status(pg_temp.lang('es'), 'active')$$, 'and resumed');
select throws_ok($$select public.set_learner_language_status(pg_temp.lang('ja'), 'archived')$$,
  '23514', 'primary_language_archived', 'the primary language cannot be archived');
select lives_ok($$select public.set_learner_language_status(pg_temp.lang('ja'), 'paused')$$,
  'the primary language can be paused');

-- Primary
select lives_ok($$select public.set_primary_language(pg_temp.lang('es'))$$, 'another language becomes primary');
select is(pg_temp.state('ja') || ',' || pg_temp.state('es'), 'paused:false,active:true', 'exactly one primary language');
select lives_ok($$select public.set_learner_language_status(pg_temp.lang('ja'), 'archived')$$,
  'the former primary language can now be archived');
select throws_ok($$select public.set_primary_language(pg_temp.lang('ja'))$$, '42501', 'not_found',
  'an archived language cannot become primary');
select lives_ok($$select public.set_primary_language(pg_temp.lang('es'))$$, 'making the primary language primary again is harmless');
select is((select count(*)::int from public.learner_languages where is_primary), 1, 'still one primary language');

-- The ten-language limit holds when an archived language comes back.
select lives_ok($$select public.add_learner_language(code) from public.languages
                   where is_learnable and code not in ('ja', 'es') order by code limit 9$$,
  'the learner fills the remaining nine places');
select throws_ok($$select public.set_learner_language_status(pg_temp.lang('ja'), 'active')$$,
  '54000', 'too_many_languages', 'an archived language cannot come back past the limit');
reset role;

-- Other people
select pg_temp.act_as('acacacac-0000-4000-8000-000000000002');
select throws_ok($$select public.set_learner_language_status(pg_temp.lang('es'), 'paused')$$, '42501', 'not_found',
  'nobody changes another learner''s status');
select throws_ok($$select public.set_primary_language(pg_temp.lang('ja'))$$, '42501', 'not_found',
  'nobody changes another learner''s primary language');
reset role;
select is(pg_temp.state('es'), 'active:true', 'the learner''s languages are unchanged');

select pg_temp.act_as('acacacac-0000-4000-8000-000000000003');
select throws_ok($$select public.set_primary_language(pg_temp.lang('es'))$$, '42501', 'not_eligible',
  'an account still at the age gate changes nothing');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select public.set_learner_language_status(pg_temp.lang('es'), 'paused')$$, '42501', 'not_signed_in',
  'signed-out callers are refused');

select * from finish();
rollback;
