-- Task 1.22, part 1: self-service data export (architecture section 8, U2, ADR 0011).
-- The export runs under the user's own session: every table it reads lets the user read
-- their own rows through RLS, and the file goes to a private bucket where only the owner can
-- write and read their own folder. No secret key is involved.

-- ---------------------------------------------------------------------------
-- data_requests: export and (part 2) deletion requests, one open request per kind per user.
-- ---------------------------------------------------------------------------
create table public.data_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles on delete cascade,
  kind            text not null check (kind in ('export', 'deletion')),
  status          text not null default 'pending'
                    check (status in ('pending', 'completed', 'cancelled', 'failed')),
  requested_at    timestamptz not null default now(),
  scheduled_for   timestamptz,
  completed_at    timestamptz,
  file_path       text check (file_path is null or char_length(file_path) <= 200),
  file_expires_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((status = 'completed') = (completed_at is not null)),
  check (kind = 'export' or file_path is null)
);
create trigger set_updated_at before update on public.data_requests
  for each row execute function private.set_updated_at();
create unique index data_requests_one_open on public.data_requests (user_id, kind)
  where status = 'pending';
create index data_requests_user on public.data_requests (user_id, kind, requested_at desc);

alter table public.data_requests enable row level security;
grant select on public.data_requests to authenticated;
create policy data_requests_select_self on public.data_requests for select to authenticated
  using (user_id = (select auth.uid()));
create policy data_requests_mfa on public.data_requests as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));

-- ---------------------------------------------------------------------------
-- Own rows the export needs that RLS did not show the user before. Classroom memberships
-- stay as they are: when access ends the student reads nothing of the classroom (ADR 0021).
-- ---------------------------------------------------------------------------
-- A school's attestation about this student is the student's personal data too.
create policy student_attestations_select_self on public.student_attestations for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Export RPCs
-- ---------------------------------------------------------------------------
-- Opens an export: at most one at a time and one completed export per 24 hours. A pending
-- export older than 15 minutes is taken as failed (the request died), so it never blocks.
create function public.request_data_export()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
  v_id uuid;
begin
  perform 1 from public.profiles where id = v_user for update;  -- one request at a time
  update public.data_requests set status = 'failed'
   where user_id = v_user and kind = 'export' and status = 'pending'
     and requested_at < now() - interval '15 minutes';
  if exists (select 1 from public.data_requests
              where user_id = v_user and kind = 'export' and status = 'pending') then
    raise exception 'export_in_progress' using errcode = '55000';
  end if;
  if exists (select 1 from public.data_requests
              where user_id = v_user and kind = 'export' and status = 'completed'
                and completed_at > now() - interval '24 hours') then
    raise exception 'export_rate_limited' using errcode = '54000';
  end if;
  insert into public.data_requests (user_id, kind) values (v_user, 'export') returning id into v_id;
  perform private.audit('account.export_requested', null, 'user', v_user);
  return v_id;
end
$$;
revoke execute on function public.request_data_export() from public, anon;
grant execute on function public.request_data_export() to authenticated;

-- Marks the caller's pending export as done once its file is stored. The path is fixed by
-- the request, so a caller cannot point the record at another file.
create function public.complete_data_export(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
  v_path text := v_user::text || '/' || p_request::text || '.zip';
begin
  if not exists (select 1 from storage.objects where bucket_id = 'exports' and name = v_path) then
    raise exception 'export_file_missing' using errcode = '22023';
  end if;
  update public.data_requests
     set status = 'completed', completed_at = now(), file_path = v_path,
         file_expires_at = now() + interval '7 days'
   where id = p_request and user_id = v_user and kind = 'export' and status = 'pending';
  if not found then
    raise exception 'not_found' using errcode = '42501';
  end if;
end
$$;
revoke execute on function public.complete_data_export(uuid) from public, anon;
grant execute on function public.complete_data_export(uuid) to authenticated;

-- Marks the caller's pending export as failed, so they can try again at once.
create function public.fail_data_export(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
  update public.data_requests set status = 'failed'
   where id = p_request and user_id = v_user and kind = 'export' and status = 'pending';
end
$$;
revoke execute on function public.fail_data_export(uuid) from public, anon;
grant execute on function public.fail_data_export(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private `exports` bucket, files at {user_id}/{request_id}.zip.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exports', 'exports', false, 10485760, array['application/zip'])
on conflict (id) do nothing;

-- Upload only into the caller's folder, only for their own pending export, never overwrite.
create policy exports_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.data_requests r
                 where r.user_id = (select auth.uid()) and r.kind = 'export'
                   and r.status = 'pending'
                   and objects.name = r.user_id::text || '/' || r.id::text || '.zip')
  );
-- Read (and sign links to) only the caller's own files.
create policy exports_select_own on storage.objects for select to authenticated
  using (bucket_id = 'exports' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Remove own old files; a new export replaces the previous one.
create policy exports_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'exports' and (storage.foldername(name))[1] = (select auth.uid())::text);
