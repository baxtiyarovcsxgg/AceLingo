-- Account deletion request, grace-period lock and manual purge (task 1.22; section 8, ADR 0012).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(30);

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

-- 1 learner who deletes, 2 sole school admin, 3 co-admin, 4 classmate who stays
select pg_temp.adult('aeaeaeae-0000-4000-8000-000000000001', 'leaver');
select pg_temp.adult('aeaeaeae-0000-4000-8000-000000000002', 'soleadmin');
select pg_temp.adult('aeaeaeae-0000-4000-8000-000000000003', 'coadmin');
select pg_temp.adult('aeaeaeae-0000-4000-8000-000000000004', 'stayer');
insert into public.organizations (id, slug, name, type, country_code)
values ('aeaeaeae-0000-4000-8000-0000000000a1', 'del-school', 'S', 'school', 'UZ');
insert into public.organization_members (org_id, user_id, role) values
  ('aeaeaeae-0000-4000-8000-0000000000a1', 'aeaeaeae-0000-4000-8000-000000000002', 'institution_admin'),
  ('aeaeaeae-0000-4000-8000-0000000000a1', 'aeaeaeae-0000-4000-8000-000000000001', 'student'),
  ('aeaeaeae-0000-4000-8000-0000000000a1', 'aeaeaeae-0000-4000-8000-000000000004', 'student');

-- The leaver has data in every kind of table.
select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000001');
select public.record_consent('marketing', true);
select public.add_learner_language('ja', null,
  (select id from public.proficiency_levels where framework_code = 'jlpt' and code = 'N5'));
select public.ensure_personal_organization();
select public.request_data_export();
reset role;
select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000004');
select public.add_learner_language('es', null,
  (select id from public.proficiency_levels where framework_code = 'cefr' and code = 'A1'));
reset role;

-- Request
select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000002');
select throws_ok($$select public.request_account_deletion()$$, '55000', 'sole_admin',
  'the only admin of a school must hand over first');
reset role;
insert into public.organization_members (org_id, user_id, role)
values ('aeaeaeae-0000-4000-8000-0000000000a1', 'aeaeaeae-0000-4000-8000-000000000003', 'institution_admin');
select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000002');
select lives_ok($$select public.request_account_deletion()$$, 'with a second admin the request is accepted');
select lives_ok($$select public.cancel_account_deletion()$$, 'and can be cancelled');
select throws_ok($$select public.cancel_account_deletion()$$, '55000', 'no_deletion_requested',
  'cancelling twice is refused');
reset role;

select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000001');
create temp table due as select public.request_account_deletion() as at;
select ok((select at from due) between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour',
  'deletion is scheduled 30 days ahead');
select throws_ok($$select public.request_account_deletion()$$, '55000', 'deletion_already_requested',
  'a second request is refused');
select is((select kind || ':' || status from public.data_requests where kind = 'deletion'), 'deletion:pending',
  'the request is recorded');

-- Grace period: the account is locked but can read, export and cancel.
select is(private.is_eligible(), false, 'a pending account is no longer eligible');
select throws_ok($$select public.add_learner_language('ko')$$, '42501', 'not_eligible', 'it adds no languages');
select throws_ok($$update public.user_settings set daily_goal_minutes = 60 where user_id = auth.uid()$$,
  '42501', null, 'it changes no settings');
select throws_ok($$update public.profiles set display_name = 'changed' where id = auth.uid()$$,
  '42501', null, 'it changes no profile');
select throws_ok($$select public.create_organization('X', 'del-x', 'school', 'UZ')$$, '42501', 'deletion_pending',
  'it creates no organization');
select is((select count(*)::int from public.learner_languages), 1, 'it still reads its data');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'account.deletion_requested'
            and target_id = 'aeaeaeae-0000-4000-8000-000000000001'), 1, 'the request is audited');

-- A pending co-admin administers nothing.
select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000003');
select public.request_account_deletion();
select throws_ok($$select public.invite_member('aeaeaeae-0000-4000-8000-0000000000a1', 'x@example.test', 'student', 7)$$,
  '42501', 'deletion_pending', 'a pending admin cannot invite');
select public.cancel_account_deletion();
reset role;

-- Purge
select throws_ok($$select private.purge_account('aeaeaeae-0000-4000-8000-000000000001')$$, '55000',
  'grace_period_running', 'nothing is purged before the 30 days end');
select throws_ok($$select private.purge_account('aeaeaeae-0000-4000-8000-000000000004')$$, '55000',
  'no_deletion_requested', 'only requested deletions are purged');
update public.account_state set deletion_requested_at = now() - interval '31 days',
       deletion_scheduled_for = now() - interval '1 day'
 where user_id = 'aeaeaeae-0000-4000-8000-000000000001';
select is((select array_agg(user_id) from private.due_account_deletions),
  array['aeaeaeae-0000-4000-8000-000000000001'::uuid], 'the admin sees the due account');

select pg_temp.act_as('aeaeaeae-0000-4000-8000-000000000001');
select throws_ok($$select private.purge_account('aeaeaeae-0000-4000-8000-000000000001')$$, '42501', null,
  'users cannot run the purge');
reset role;

create temp table purge_result as
  select private.purge_account('aeaeaeae-0000-4000-8000-000000000001') as pseudonym;
select is((select count(*)::int from public.profiles where id = 'aeaeaeae-0000-4000-8000-000000000001'), 0,
  'the profile is gone');
select is((select count(*)::int from public.learner_languages where user_id = 'aeaeaeae-0000-4000-8000-000000000001')
         + (select count(*)::int from public.learner_level_events where user_id = 'aeaeaeae-0000-4000-8000-000000000001'),
  0, 'languages and level history are gone');
select is((select count(*)::int from public.organization_members where user_id = 'aeaeaeae-0000-4000-8000-000000000001')
         + (select count(*)::int from public.data_requests where user_id = 'aeaeaeae-0000-4000-8000-000000000001')
         + (select count(*)::int from public.user_settings where user_id = 'aeaeaeae-0000-4000-8000-000000000001'),
  0, 'memberships, requests and settings are gone');
select is((select count(*)::int from public.organizations where personal_owner_id = 'aeaeaeae-0000-4000-8000-000000000001'), 0,
  'the personal organization is gone');
select is((select count(*)::int from public.consent_records
            where subject_pseudonym = (select pseudonym from purge_result) and user_id is null), 3,
  'consent records are kept under a pseudonym');
select is((select count(*)::int from public.audit_logs
            where 'aeaeaeae-0000-4000-8000-000000000001' in (actor_id, target_id)), 0,
  'no audit entry names the user any more');
select is((select count(*)::int from public.audit_logs
            where action = 'account.purged' and target_id = (select pseudonym from purge_result)), 1,
  'the purge itself is audited by pseudonym');
select is((select count(*)::int from public.learner_languages where user_id = 'aeaeaeae-0000-4000-8000-000000000004'), 1,
  'other learners keep their data');
select is((select count(*)::int from public.organizations where id = 'aeaeaeae-0000-4000-8000-0000000000a1'), 1,
  'the school stays');
select throws_ok($$delete from public.learner_level_events$$, '42501', 'learner_level_events is append-only',
  'the append-only guards are on again after the purge');
select throws_ok($$update public.consent_records set purpose = purpose$$, '42501', 'consent_records is append-only',
  'for consent records too');

select * from finish();
rollback;
