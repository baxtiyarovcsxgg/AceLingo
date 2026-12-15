-- Self-service data export (task 1.22; architecture section 8, U2).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(18);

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
create function pg_temp.req(p_name text) returns uuid language sql stable as $$
  select id from ids where name = p_name $$;
grant execute on function pg_temp.req(text) to authenticated;

select pg_temp.adult('adadadad-0000-4000-8000-000000000001', 'owner');
select pg_temp.adult('adadadad-0000-4000-8000-000000000002', 'other');

select pg_temp.act_as('adadadad-0000-4000-8000-000000000001');
insert into ids values ('first', public.request_data_export());
select is((select status from public.data_requests where id = pg_temp.req('first')), 'pending',
  'an export request starts pending');
select throws_ok($$select public.request_data_export()$$, '55000', 'export_in_progress',
  'only one export runs at a time');
select throws_ok($$select public.complete_data_export(pg_temp.req('first'))$$, '22023', 'export_file_missing',
  'an export completes only once its file is stored');

-- Storage
select throws_ok($$insert into storage.objects (bucket_id, name)
                   values ('exports', 'adadadad-0000-4000-8000-000000000002/' || pg_temp.req('first') || '.zip')$$,
  '42501', null, 'nobody uploads into another user''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name)
                   values ('exports', 'adadadad-0000-4000-8000-000000000001/anything.zip')$$,
  '42501', null, 'uploads must match a pending export request');
select lives_ok($$insert into storage.objects (bucket_id, name)
                  values ('exports', 'adadadad-0000-4000-8000-000000000001/' || pg_temp.req('first') || '.zip')$$,
  'the owner uploads the file of their pending export');
select lives_ok($$select public.complete_data_export(pg_temp.req('first'))$$, 'and completes the export');
select is((select status || ':' || file_path || ':' || (file_expires_at > now() + interval '6 days')::text
             from public.data_requests where id = pg_temp.req('first')),
  'completed:adadadad-0000-4000-8000-000000000001/' || pg_temp.req('first') || '.zip:true',
  'the record points at the file, which expires in 7 days');
select throws_ok($$insert into storage.objects (bucket_id, name)
                   values ('exports', 'adadadad-0000-4000-8000-000000000001/' || pg_temp.req('first') || '.zip')$$,
  '42501', null, 'a completed export''s file cannot be uploaded again');
select throws_ok($$select public.request_data_export()$$, '54000', 'export_rate_limited',
  'one completed export per 24 hours');
select is((select count(*)::int from storage.objects where bucket_id = 'exports'), 1, 'the owner sees their file');
select is((select count(*)::int from public.audit_logs where action = 'account.export_requested'
            and target_id = 'adadadad-0000-4000-8000-000000000001'), 0,
  'users do not read audit logs about themselves (admins do)');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'account.export_requested'
            and target_id = 'adadadad-0000-4000-8000-000000000001'), 1, 'the request is audited');

-- Other people
select pg_temp.act_as('adadadad-0000-4000-8000-000000000002');
select is((select count(*)::int from storage.objects where bucket_id = 'exports'), 0,
  'another user cannot see the file');
select is((select count(*)::int from public.data_requests), 0, 'nor the request');
select throws_ok($$select public.complete_data_export(pg_temp.req('first'))$$, '22023', 'export_file_missing',
  'nor complete it (the path is the caller''s own)');
reset role;
-- Deletes go through the Storage API, which applies exports_delete_own; Playwright covers it.

-- A failed export does not block the next one; a stale pending one counts as failed.
select pg_temp.act_as('adadadad-0000-4000-8000-000000000002');
insert into ids values ('second', public.request_data_export());
select public.fail_data_export(pg_temp.req('second'));
select lives_ok($$select public.request_data_export()$$, 'after a failure the user can try again');
reset role;
update public.data_requests set requested_at = now() - interval '1 hour'
 where user_id = 'adadadad-0000-4000-8000-000000000002' and status = 'pending';
select pg_temp.act_as('adadadad-0000-4000-8000-000000000002');
select lives_ok($$select public.request_data_export()$$, 'a pending export older than 15 minutes does not block');
reset role;

select * from finish();
rollback;
