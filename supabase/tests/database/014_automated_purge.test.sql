-- Automated purge worker functions (ADR 0028): claims, purge with the login, ledger status.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(27);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.adult(p_id uuid, p_name text) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values (p_id, p_name || '@example.test', now(),
    jsonb_build_object('display_name', p_name, 'residence_country', 'UZ', 'terms_accepted', true,
                       'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));
$$;
create function pg_temp.make_due(p_id uuid) returns void language sql as $$
  update public.account_state set deletion_requested_at = now() - interval '31 days',
         deletion_scheduled_for = now() - interval '1 day'
   where user_id = p_id;
$$;

-- 1 due learner, 2 learner in the grace period, 3 learner who signed an attestation,
-- 4 learner who stays, 5 due learner who tries to keep the account after the claim
select pg_temp.adult('bfbfbfbf-0000-4000-8000-000000000001', 'due');
select pg_temp.adult('bfbfbfbf-0000-4000-8000-000000000002', 'waiting');
select pg_temp.adult('bfbfbfbf-0000-4000-8000-000000000003', 'attester');
select pg_temp.adult('bfbfbfbf-0000-4000-8000-000000000004', 'stayer');
select pg_temp.adult('bfbfbfbf-0000-4000-8000-000000000005', 'latecomer');

select pg_temp.act_as('bfbfbfbf-0000-4000-8000-000000000001');
select public.add_learner_language('ja', null,
  (select id from public.proficiency_levels where framework_code = 'jlpt' and code = 'N5'));
select public.request_account_deletion();
reset role;
select pg_temp.act_as('bfbfbfbf-0000-4000-8000-000000000002');
select public.request_account_deletion();
reset role;
select pg_temp.act_as('bfbfbfbf-0000-4000-8000-000000000005');
select public.request_account_deletion();
reset role;
select pg_temp.make_due('bfbfbfbf-0000-4000-8000-000000000001');
select pg_temp.make_due('bfbfbfbf-0000-4000-8000-000000000005');
-- The attester: a due request and a school attestation they signed (inserted directly).
update public.account_state set deletion_requested_at = now() - interval '31 days',
       deletion_scheduled_for = now() - interval '1 day'
 where user_id = 'bfbfbfbf-0000-4000-8000-000000000003';
insert into public.organizations (id, slug, name, type, country_code)
values ('bfbfbfbf-0000-4000-8000-0000000000a1', 'purge-school', 'S', 'school', 'UZ');
insert into public.organization_invitations (id, org_id, email, role, token_hash, expires_at)
values ('bfbfbfbf-0000-4000-8000-0000000000b1', 'bfbfbfbf-0000-4000-8000-0000000000a1',
        'kid@example.test', 'student', sha256('kid'::bytea), now() + interval '1 day');
insert into public.student_attestations (org_id, invitation_id, basis, attested_by, agreement_version,
                                         statement_version)
values ('bfbfbfbf-0000-4000-8000-0000000000a1', 'bfbfbfbf-0000-4000-8000-0000000000b1',
        'school_legal_basis', 'bfbfbfbf-0000-4000-8000-000000000003', 'v1', 'v1');

-- Storage: an export file of the due learner and one of the stayer.
insert into storage.objects (bucket_id, name)
values ('exports', 'bfbfbfbf-0000-4000-8000-000000000001/one.zip'),
       ('exports', 'bfbfbfbf-0000-4000-8000-000000000004/two.zip');

-- Who may call the worker functions
select ok(not has_function_privilege('authenticated', 'public.purge_due_accounts(integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.purge_claim_account(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.purge_claimed_account(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.purge_ledger_status(uuid[])', 'execute'),
  'signed-in users cannot call any worker function');
select ok(has_function_privilege('service_role', 'public.purge_due_accounts(integer)', 'execute')
      and has_function_privilege('service_role', 'public.purge_claimed_account(uuid)', 'execute'),
  'the worker (service_role) can');
select ok(not has_function_privilege('service_role', 'private.purge_account(uuid)', 'execute'),
  'the worker cannot call the unchecked purge directly');

set local role service_role;

-- Worklist
select is(
  array(select user_id::text || ':' || coalesce(blocked, 'ok') from public.purge_due_accounts() order by user_id),
  array['bfbfbfbf-0000-4000-8000-000000000001:ok',
        'bfbfbfbf-0000-4000-8000-000000000003:attestations_signed_by_user',
        'bfbfbfbf-0000-4000-8000-000000000005:ok'],
  'only due accounts are listed, with the reason one is blocked');
select is((select count(*)::int from public.purge_due_accounts(1)), 1, 'the limit applies');

-- Claims
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000002'), 'grace_period_running',
  'an account in the grace period is not claimed');
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000004'), 'no_deletion_requested',
  'an account nobody asked to delete is not claimed');
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000003'), 'attestations_signed_by_user',
  'an account that signed an attestation is not claimed');
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-0000000000ff'), 'not_found',
  'an unknown id is reported');
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000005'), 'claimed', 'a due account is claimed');
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000005'), 'claimed', 'claiming again is harmless');

select throws_ok($$select public.purge_claimed_account('bfbfbfbf-0000-4000-8000-000000000001')$$, '55000',
  'not_claimed', 'an unclaimed account is not purged');
select throws_ok($$select public.purge_claimed_account('bfbfbfbf-0000-4000-8000-000000000002')$$, '55000',
  'not_claimed', 'nor one in the grace period');
reset role;

-- A claimed account can no longer be kept.
select pg_temp.act_as('bfbfbfbf-0000-4000-8000-000000000005');
select throws_ok($$select public.cancel_account_deletion()$$, '55000', 'purge_in_progress',
  'a claimed account cannot be kept any more');
reset role;
select pg_temp.act_as('bfbfbfbf-0000-4000-8000-000000000002');
select lives_ok($$select public.cancel_account_deletion()$$, 'an unclaimed account still can');
select public.request_account_deletion();
reset role;

-- Even a stray claim purges nothing before the date.
insert into private.purge_claims (user_id) values ('bfbfbfbf-0000-4000-8000-000000000002');
set local role service_role;
select throws_ok($$select public.purge_claimed_account('bfbfbfbf-0000-4000-8000-000000000002')$$, '55000',
  'grace_period_running', 'a claim does not shorten the grace period');

-- Purge
select is(public.purge_claim_account('bfbfbfbf-0000-4000-8000-000000000001'), 'claimed', 'the due learner is claimed');
select lives_ok($$select public.purge_claimed_account('bfbfbfbf-0000-4000-8000-000000000001')$$,
  'and purged');
reset role;
select is((select count(*)::int from public.profiles where id = 'bfbfbfbf-0000-4000-8000-000000000001'), 0,
  'the profile is gone');
select is((select count(*)::int from auth.users where id = 'bfbfbfbf-0000-4000-8000-000000000001'), 0,
  'the login is gone in the same transaction');
select is((select count(*)::int from public.learner_languages where user_id = 'bfbfbfbf-0000-4000-8000-000000000001'), 0,
  'the languages are gone');
select is((select count(*)::int from private.purge_claims where user_id = 'bfbfbfbf-0000-4000-8000-000000000001'), 0,
  'the claim is gone too');
select is((select count(*)::int from public.audit_logs where action = 'account.purged'), 1,
  'the purge is audited');
select is((select count(*)::int from auth.users where id = 'bfbfbfbf-0000-4000-8000-000000000004'), 1,
  'other logins stay');

-- Ledger status
set local role service_role;
select is(
  array(select format('%s:%s:%s:%s', user_id, has_profile, has_login, files)
          from public.purge_ledger_status(array['bfbfbfbf-0000-4000-8000-000000000001',
                                                'bfbfbfbf-0000-4000-8000-000000000004',
                                                'bfbfbfbf-0000-4000-8000-000000000001']::uuid[])),
  array['bfbfbfbf-0000-4000-8000-000000000001:f:f:{exports/bfbfbfbf-0000-4000-8000-000000000001/one.zip}',
        'bfbfbfbf-0000-4000-8000-000000000004:t:t:{exports/bfbfbfbf-0000-4000-8000-000000000004/two.zip}'],
  'the status shows what is left of each person, once per id');
select throws_ok($$select * from public.purge_ledger_status(array(select gen_random_uuid() from generate_series(1, 1001)))$$,
  '54000', 'too_many_ids', 'at most 1000 ids per call');
reset role;

select is(
  (select array_agg(format('%s.%s:%s', tgrelid::regclass, tgname, tgenabled) order by tgrelid::regclass::text)
     from pg_trigger
    where tgname in ('append_only', 'learner_languages_no_delete')
      and tgrelid in ('public.consent_records'::regclass, 'public.audit_logs'::regclass,
                      'public.learner_level_events'::regclass, 'public.learner_languages'::regclass)),
  array['audit_logs.append_only:O', 'consent_records.append_only:O',
        'learner_languages.learner_languages_no_delete:O', 'learner_level_events.append_only:O'],
  'the append-only guards are on again after the purge');

select * from finish();
rollback;
