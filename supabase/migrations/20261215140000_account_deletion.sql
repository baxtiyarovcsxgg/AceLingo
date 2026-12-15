-- Task 1.22, part 2: account deletion with a 30-day grace period (architecture section 8)
-- and the manual, audited purge of ADR 0012. Automated purging (ledger, worker, Edge
-- Function) is built before public launch.

-- ---------------------------------------------------------------------------
-- Lock: an account with a pending deletion is no longer eligible, so every RLS write check
-- and every RPC that needs an eligible user refuses it. It can still read, export its data
-- and cancel the deletion.
-- ---------------------------------------------------------------------------
create or replace function private.is_eligible()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.account_state
                  where user_id = (select auth.uid()) and eligibility = 'eligible'
                    and deletion_requested_at is null);
$$;

-- The same lock for organization actions and joining: a pending account administers,
-- creates and joins nothing.
create function private.assert_not_pending_deletion(p_user uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (select 1 from public.account_state
              where user_id = p_user and deletion_requested_at is not null) then
    raise exception 'deletion_pending' using errcode = '42501';
  end if;
end
$$;
revoke execute on function private.assert_not_pending_deletion(uuid) from public, anon, authenticated;

create or replace function private.assert_org_admin(p_org uuid)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
  perform private.assert_not_pending_deletion(v_user);
  if p_org is null or not private.is_active_member(p_org, v_user, '{institution_admin}') then
    raise exception 'not_org_admin' using errcode = '42501';
  end if;
  return v_user;
end
$$;

create or replace function private.assert_can_join()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_state public.account_state;
begin
  if v_user is null or not private.mfa_satisfied() then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  perform private.assert_not_pending_deletion(v_user);
  select * into v_state from public.account_state where user_id = v_user;
  if v_state.eligibility is distinct from 'eligible'
     or private.registration_allowed(v_state.residence_country, v_state.birth_month, 'self') <> 'ok' then
    raise exception 'not_eligible' using errcode = '42501';
  end if;
  return v_user;
end
$$;

-- The name and avatar stay as they are while the account waits for deletion.
drop policy profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid())
              and not exists (select 1 from public.account_state s
                               where s.user_id = (select auth.uid())
                                 and s.deletion_requested_at is not null));

-- ---------------------------------------------------------------------------
-- Request and cancel
-- ---------------------------------------------------------------------------
-- Schedules the caller's deletion in 30 days. Refused while the caller is the only active
-- admin of a school, language school or company: they transfer the role first. The app
-- re-authenticates the user before calling and signs out every session afterwards.
create function public.request_account_deletion()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
  v_due timestamptz := now() + interval '30 days';
begin
  perform 1 from public.account_state where user_id = v_user for update;
  if exists (select 1 from public.account_state
              where user_id = v_user and deletion_requested_at is not null) then
    raise exception 'deletion_already_requested' using errcode = '55000';
  end if;
  if exists (
    select 1
      from public.organization_members m
      join public.organizations o on o.id = m.org_id and o.deleted_at is null and o.type <> 'personal'
     where m.user_id = v_user and m.role = 'institution_admin' and m.status = 'active'
       and not exists (select 1 from public.organization_members other
                        where other.org_id = m.org_id and other.user_id <> v_user
                          and other.role = 'institution_admin' and other.status = 'active')) then
    raise exception 'sole_admin' using errcode = '55000';
  end if;
  update public.account_state
     set deletion_requested_at = now(), deletion_scheduled_for = v_due
   where user_id = v_user;
  insert into public.data_requests (user_id, kind, scheduled_for) values (v_user, 'deletion', v_due);
  perform private.audit('account.deletion_requested', null, 'user', v_user);
  return v_due;
end
$$;
revoke execute on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

create function public.cancel_account_deletion()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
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
revoke execute on function public.cancel_account_deletion() from public, anon;
grant execute on function public.cancel_account_deletion() to authenticated;

-- ---------------------------------------------------------------------------
-- Manual purge (ADR 0012). Run by a platform admin from the SQL editor or psql as postgres:
--   select * from private.due_account_deletions;
--   select private.purge_account('<user id>');
-- then delete the Auth user and their Storage folders (docs/runbooks/account-deletion.md).
-- No API role can execute it. The append-only guards are switched off only inside this
-- function's transaction, which holds the tables' exclusive locks until it commits, so no
-- other session ever sees them off. The dedicated acelingo_purger role of the design comes
-- with the automated purge before public launch.
-- ---------------------------------------------------------------------------
create view private.due_account_deletions as
select s.user_id, s.deletion_requested_at, s.deletion_scheduled_for
  from public.account_state s
 where s.deletion_scheduled_for <= now()
 order by s.deletion_scheduled_for;
revoke all on private.due_account_deletions from public, anon, authenticated;

-- Removes the user's rows: consent records and audit entries are pseudonymised (R1), level
-- history and languages are deleted, the personal organization goes with its classrooms, and
-- deleting the profile cascades to settings, memberships, attestations and requests.
-- Returns the pseudonym recorded in the audit log.
create function private.purge_account(p_user uuid)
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

  insert into public.audit_logs (actor_id, action, target_type, target_id)
  values (null, 'account.purged', 'user', v_pseudonym);
  return v_pseudonym;
end
$$;
revoke execute on function private.purge_account(uuid) from public, anon, authenticated;
