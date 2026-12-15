-- Nightly tidy job (ADR 0029): which export files go, record upkeep, IP removal.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(13);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('cdcdcdcd-0000-4000-8000-000000000001', 'tidy@example.test', now(),
        jsonb_build_object('display_name', 'tidy', 'residence_country', 'UZ', 'terms_accepted', true,
                           'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));

-- r1 completed and still kept, r2 completed and expired, r3 pending for an hour,
-- r4 pending for a minute
insert into public.data_requests (id, user_id, kind, status, requested_at, completed_at, file_path, file_expires_at)
values
  ('cdcdcdcd-0000-4000-8000-0000000000a1', 'cdcdcdcd-0000-4000-8000-000000000001', 'export', 'completed',
   now() - interval '2 days', now() - interval '2 days',
   'cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a1.zip', now() + interval '5 days'),
  ('cdcdcdcd-0000-4000-8000-0000000000a2', 'cdcdcdcd-0000-4000-8000-000000000001', 'export', 'completed',
   now() - interval '9 days', now() - interval '9 days',
   'cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a2.zip', now() - interval '2 days');
insert into public.data_requests (id, user_id, kind, status, requested_at)
values ('cdcdcdcd-0000-4000-8000-0000000000a3', 'cdcdcdcd-0000-4000-8000-000000000001', 'export', 'pending',
        now() - interval '1 hour');
-- A second open export is refused by the one-open-request index, so r4 belongs to a deletion.
insert into public.data_requests (id, user_id, kind, status, requested_at, scheduled_for)
values ('cdcdcdcd-0000-4000-8000-0000000000a4', 'cdcdcdcd-0000-4000-8000-000000000001', 'deletion', 'pending',
        now() - interval '1 hour', now() + interval '29 days');

insert into storage.buckets (id, name) values ('avatars-probe', 'avatars-probe');
insert into storage.objects (bucket_id, name, created_at) values
  ('exports', 'cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a1.zip', now() - interval '2 days'),
  ('exports', 'cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a2.zip', now() - interval '9 days'),
  ('exports', 'cdcdcdcd-0000-4000-8000-000000000001/orphan.zip', now() - interval '3 hours'),
  ('exports', 'cdcdcdcd-0000-4000-8000-000000000001/uploading.zip', now() - interval '5 minutes'),
  ('avatars-probe', 'cdcdcdcd-0000-4000-8000-000000000001/old.png', now() - interval '30 days');

insert into public.audit_logs (action, ip, created_at) values
  ('tidy.old', '192.0.2.0', now() - interval '91 days'),
  ('tidy.recent', '192.0.2.0', now() - interval '10 days');

select ok(not has_function_privilege('authenticated', 'public.tidy_export_files(integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.tidy_records()', 'execute'),
  'signed-in users cannot run the tidy functions');

set local role service_role;
select is(public.tidy_export_files(),
  array['cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a2.zip',
        'cdcdcdcd-0000-4000-8000-000000000001/orphan.zip'],
  'expired and orphaned export files go; the kept file and a fresh upload stay; other buckets are not touched');
select is(cardinality(public.tidy_export_files(1)), 1, 'the limit applies');
reset role;

-- The worker removes the files through the Storage API (here: directly, as the API would).
set local storage.allow_delete_query = 'true';
delete from storage.objects
 where bucket_id = 'exports' and name in ('cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a2.zip',
                                         'cdcdcdcd-0000-4000-8000-000000000001/orphan.zip');
reset storage.allow_delete_query;

set local role service_role;
create temp table result as select public.tidy_records() as counts;
reset role;
select is((select counts from result),
  '{"stale_exports_failed": 1, "export_paths_cleared": 1, "audit_ips_removed": 1}'::jsonb,
  'the counts say what changed');
select is((select status from public.data_requests where id = 'cdcdcdcd-0000-4000-8000-0000000000a3'), 'failed',
  'an export pending for an hour failed');
select is((select status from public.data_requests where id = 'cdcdcdcd-0000-4000-8000-0000000000a4'), 'pending',
  'a pending deletion request is not touched');
select is((select file_path from public.data_requests where id = 'cdcdcdcd-0000-4000-8000-0000000000a2'), null,
  'the expired export no longer points at its removed file');
select is((select file_path from public.data_requests where id = 'cdcdcdcd-0000-4000-8000-0000000000a1'),
  'cdcdcdcd-0000-4000-8000-000000000001/cdcdcdcd-0000-4000-8000-0000000000a1.zip',
  'the kept export keeps its file');
select is((select ip from public.audit_logs where action = 'tidy.old'), null, 'an old IP address is removed');
select is((select ip::text from public.audit_logs where action = 'tidy.recent'), '192.0.2.0/32',
  'a recent one stays');

set local role service_role;
select is(public.tidy_records(),
  '{"stale_exports_failed": 0, "export_paths_cleared": 0, "audit_ips_removed": 0}'::jsonb,
  'a second run changes nothing');
reset role;

-- The guard lets only the IP go.
select throws_ok($$update public.audit_logs set action = 'tidy.changed' where action = 'tidy.recent'$$,
  '42501', 'audit_logs is append-only', 'audit entries cannot be changed otherwise');
select throws_ok($$update public.audit_logs set ip = null, metadata = '{"x": 1}' where action = 'tidy.recent'$$,
  '42501', null, 'not even together with removing the IP');

select * from finish();
rollback;
