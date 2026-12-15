-- Nightly tidy job (ADR 0029). scripts/tidy.mts, run daily by GitHub Actions with the jobs'
-- secret key, removes export files nobody can download any more, then closes stale records.

-- ---------------------------------------------------------------------------
-- Audit entries stay append-only, with one exception: the IP address may be removed
-- (ADR 0011, 90 days). The guard allows an update of an audit entry that sets ip to null
-- and changes nothing else. Nobody but postgres can update audit entries at all.
-- ---------------------------------------------------------------------------
create or replace function private.guard_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'acelingo_purger' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and tg_table_name = 'audit_logs'
     and to_jsonb(new) = jsonb_set(to_jsonb(old), '{ip}', 'null'::jsonb) then
    return new;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end
$$;

-- ---------------------------------------------------------------------------
-- Export files to remove (names in the `exports` bucket): every file that is not the kept
-- file of a completed export whose 7 days are still running. Files younger than an hour are
-- left alone, so an upload whose request is about to complete is never touched.
-- ---------------------------------------------------------------------------
create function public.tidy_export_files(p_limit integer default 1000)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(name order by name), '{}')
    from (select o.name
            from storage.objects o
           where o.bucket_id = 'exports'
             and o.created_at < now() - interval '1 hour'
             and not exists (select 1 from public.data_requests r
                              where r.kind = 'export' and r.status = 'completed'
                                and r.file_path = o.name and r.file_expires_at > now())
           order by o.name
           limit least(greatest(coalesce(p_limit, 1000), 1), 1000)) f;
$$;
revoke execute on function public.tidy_export_files(integer) from public, anon, authenticated;
grant execute on function public.tidy_export_files(integer) to service_role;

-- ---------------------------------------------------------------------------
-- Record upkeep, after the files are gone. Returns what it changed.
--  * exports still pending after 15 minutes failed (the request died);
--  * an expired export whose file is gone no longer points at it;
--  * IP addresses in audit entries older than 90 days are removed.
-- ---------------------------------------------------------------------------
create function public.tidy_records()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_failed integer;
  v_cleared integer;
  v_ips integer;
begin
  update public.data_requests set status = 'failed'
   where kind = 'export' and status = 'pending' and requested_at < now() - interval '15 minutes';
  get diagnostics v_failed = row_count;

  update public.data_requests r set file_path = null
   where r.kind = 'export' and r.file_path is not null and r.file_expires_at <= now()
     and not exists (select 1 from storage.objects o
                      where o.bucket_id = 'exports' and o.name = r.file_path);
  get diagnostics v_cleared = row_count;

  update public.audit_logs set ip = null
   where ip is not null and created_at < now() - interval '90 days';
  get diagnostics v_ips = row_count;

  return jsonb_build_object('stale_exports_failed', v_failed, 'export_paths_cleared', v_cleared,
                            'audit_ips_removed', v_ips);
end
$$;
revoke execute on function public.tidy_records() from public, anon, authenticated;
grant execute on function public.tidy_records() to service_role;
