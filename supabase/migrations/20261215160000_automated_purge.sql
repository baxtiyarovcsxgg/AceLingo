-- Automated account purge (ADR 0028, replacing the manual procedure of ADR 0012 before public
-- launch). A worker (scripts/purge-accounts.mts, run daily by GitHub Actions) holds the
-- project's secret key and calls the service_role-only functions below. For each due
-- account it claims the account, writes the user id to a write-once S3 ledger, then purges
-- it. Every run also replays the whole ledger, so an account a backup restore brought back
-- is purged again.

-- ---------------------------------------------------------------------------
-- Claims: a claimed account is being purged and can no longer be kept. The claim closes the
-- window between the ledger write and the purge, in which a "Keep my account" click would
-- otherwise leave a ledger entry for a person who stays.
-- ---------------------------------------------------------------------------
create table private.purge_claims (
  user_id    uuid primary key,
  claimed_at timestamptz not null default now()
);
alter table private.purge_claims enable row level security;
revoke all on private.purge_claims from public, anon, authenticated, service_role;

create or replace function public.cancel_account_deletion()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
  perform 1 from public.account_state where user_id = v_user for update;
  if exists (select 1 from private.purge_claims where user_id = v_user) then
    raise exception 'purge_in_progress' using errcode = '55000';
  end if;
  update public.account_state
     set deletion_requested_at = null, deletion_scheduled_for = null
   where user_id = v_user and deletion_requested_at is not null;
  if not found then
    raise exception 'no_deletion_requested' using errcode = '55000';
  end if;
  update public.data_requests set status = 'cancelled'
   where user_id = v_user and kind = 'deletion' and status = 'pending';
  perform private.audit('account.deletion_cancelled', null, 'user', v_user);
end
$$;

-- ---------------------------------------------------------------------------
-- The purge now also removes the login, in the same transaction as the rows: the Auth user
-- (sessions, identities, factors and tokens cascade), PKCE flow state and Auth's own audit
-- entries about the user. Storage objects cannot be deleted in SQL; the worker removes them
-- through the Storage API. Still executable only by postgres, which owns the function.
-- ---------------------------------------------------------------------------
create or replace function private.purge_account(p_user uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_due timestamptz;
  v_pseudonym uuid := gen_random_uuid();
begin
  if current_user <> 'postgres' then
    raise exception 'purge_requires_postgres' using errcode = '42501';
  end if;
  select deletion_scheduled_for into v_due from public.account_state where user_id = p_user for update;
  if v_due is null then
    raise exception 'no_deletion_requested' using errcode = '55000';
  end if;
  if v_due > now() then
    raise exception 'grace_period_running' using errcode = '55000';
  end if;
  if exists (select 1 from public.student_attestations where attested_by = p_user) then
    -- A school's attestation must keep who signed it; the school transfers it first.
    raise exception 'attestations_signed_by_user' using errcode = '55000';
  end if;

  alter table public.consent_records disable trigger append_only;
  alter table public.audit_logs disable trigger append_only;
  alter table public.learner_level_events disable trigger append_only;
  alter table public.learner_languages disable trigger learner_languages_no_delete;

  update public.consent_records set user_id = null, subject_pseudonym = v_pseudonym
   where user_id = p_user;
  update public.audit_logs set actor_id = v_pseudonym where actor_id = p_user;
  update public.audit_logs set target_id = v_pseudonym
   where target_type = 'user' and target_id = p_user;
  delete from public.learner_level_events where user_id = p_user;
  delete from public.learner_languages where user_id = p_user;

  alter table public.consent_records enable trigger append_only;
  alter table public.audit_logs enable trigger append_only;
  alter table public.learner_level_events enable trigger append_only;
  alter table public.learner_languages enable trigger learner_languages_no_delete;

  delete from public.organizations where personal_owner_id = p_user;
  delete from public.profiles where id = p_user;

  delete from auth.flow_state where user_id = p_user;
  delete from auth.audit_log_entries where payload ->> 'actor_id' = p_user::text;
  delete from auth.users where id = p_user;
  delete from private.purge_claims where user_id = p_user;

  insert into public.audit_logs (actor_id, action, target_type, target_id)
  values (null, 'account.purged', 'user', v_pseudonym);
  return v_pseudonym;
end
$$;
revoke execute on function private.purge_account(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Worker functions. Executable only by service_role, which only the purge worker holds
-- (the app has no secret key, U2). None of them can remove an account whose grace period
-- is running or that nobody asked to delete: private.purge_account re-checks both.
-- ---------------------------------------------------------------------------

-- Due accounts, oldest first. `blocked` names the reason an account cannot be purged
-- automatically (a platform admin resolves it, runbook account-deletion.md).
create function public.purge_due_accounts(p_limit integer default 100)
returns table (user_id uuid, blocked text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id,
         case when exists (select 1 from public.student_attestations a where a.attested_by = s.user_id)
              then 'attestations_signed_by_user' end
    from public.account_state s
   where s.deletion_scheduled_for <= now()
   order by s.deletion_scheduled_for, s.user_id
   limit least(greatest(coalesce(p_limit, 100), 1), 1000);
$$;
revoke execute on function public.purge_due_accounts(integer) from public, anon, authenticated;
grant execute on function public.purge_due_accounts(integer) to service_role;

-- Claims a due account, so it can no longer be kept, before the worker writes the ledger.
-- Returns 'claimed', or why not: 'not_found', 'no_deletion_requested', 'grace_period_running'
-- or 'attestations_signed_by_user'.
create function public.purge_claim_account(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due timestamptz;
begin
  if not exists (select 1 from public.profiles where id = p_user) then
    return 'not_found';
  end if;
  select deletion_scheduled_for into v_due from public.account_state where user_id = p_user for update;
  if v_due is null then
    return 'no_deletion_requested';
  end if;
  if v_due > now() then
    return 'grace_period_running';
  end if;
  if exists (select 1 from public.student_attestations where attested_by = p_user) then
    return 'attestations_signed_by_user';
  end if;
  insert into private.purge_claims (user_id) values (p_user) on conflict (user_id) do nothing;
  return 'claimed';
end
$$;
revoke execute on function public.purge_claim_account(uuid) from public, anon, authenticated;
grant execute on function public.purge_claim_account(uuid) to service_role;

-- Purges a claimed account (rows and login). The pseudonym stays in the audit log; the
-- worker does not get it, so nothing outside the database links it to the user id.
create function public.purge_claimed_account(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.purge_claims where user_id = p_user) then
    raise exception 'not_claimed' using errcode = '55000';
  end if;
  perform private.purge_account(p_user);
end
$$;
revoke execute on function public.purge_claimed_account(uuid) from public, anon, authenticated;
grant execute on function public.purge_claimed_account(uuid) to service_role;

-- For each user id from the ledger: whether the database still holds the person (after a
-- restore, or a run that stopped half-way) and which Storage objects are left in a folder
-- named after them ('<bucket>/<path>'). At most 1000 ids per call.
create function public.purge_ledger_status(p_users uuid[])
returns table (user_id uuid, has_profile boolean, has_login boolean, files text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if cardinality(p_users) > 1000 then
    raise exception 'too_many_ids' using errcode = '54000';
  end if;
  return query
  select u.id,
         exists (select 1 from public.profiles p where p.id = u.id),
         exists (select 1 from auth.users a where a.id = u.id),
         coalesce((select array_agg(o.bucket_id || '/' || o.name order by o.bucket_id, o.name)
                     from storage.objects o
                    where (storage.foldername(o.name))[1] = u.id::text), '{}')
    from (select distinct unnest(coalesce(p_users, '{}')) as id) u
   order by u.id;
end
$$;
revoke execute on function public.purge_ledger_status(uuid[]) from public, anon, authenticated;
grant execute on function public.purge_ledger_status(uuid[]) to service_role;
