-- Task 1.17: invitations and membership RPCs (architecture section 7, T5, U4).
-- No user changes a membership, role or invitation by writing to a table: every change goes
-- through one of the definer functions below, which re-check the caller, enforce the rules,
-- and write one audit row in the same transaction. Refusals raise a stable code as the
-- message (the app translates it):
--   not_signed_in, not_eligible, not_org_admin, aal2_required, cannot_target_self,
--   personal_org_students_only, invalid_email, invalid_expiry, country_not_reviewed,
--   rate_limited, already_member, invitation_pending, invitation_invalid, invitation_expired,
--   invitation_not_pending, invitation_email_mismatch, membership_not_active, last_admin,
--   personal_owner_cannot_leave, not_member, school_only, no_school_agreement,
--   attestation_not_allowed, already_attested, attestation_not_active, and the refusal codes
--   of private.registration_allowed.

-- ---------------------------------------------------------------------------
-- Invitations. Only the SHA-256 hash of the 32-byte token is stored.
-- ---------------------------------------------------------------------------
create table public.organization_invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations on delete cascade,
  email       extensions.citext not null
                check (char_length(email::text) <= 254 and email::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  role        public.org_role not null,
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),
  expires_at  timestamptz not null,
  invited_by  uuid references public.profiles on delete set null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles on delete set null,
  revoked_at  timestamptz,
  revoked_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '14 days'),
  check (accepted_at is null or revoked_at is null),
  check (accepted_by is null or accepted_at is not null),
  check (revoked_by is null or revoked_at is not null)
);
create trigger set_updated_at before update on public.organization_invitations
  for each row execute function private.set_updated_at();
-- One open invitation per organization, email and role. An expired one is closed by the next
-- invite_member call for the same address.
create unique index organization_invitations_open
  on public.organization_invitations (org_id, email, role)
  where accepted_at is null and revoked_at is null;
create index organization_invitations_org_created on public.organization_invitations (org_id, created_at);
create index organization_invitations_invited_by on public.organization_invitations (invited_by);
create index organization_invitations_accepted_by on public.organization_invitations (accepted_by);
create index organization_invitations_revoked_by on public.organization_invitations (revoked_by);

-- ---------------------------------------------------------------------------
-- U4: school agreements and per-student attestations.
-- School agreements are signed outside the app (Phase 4 contract) and recorded by platform
-- admins with the secret key, so authenticated users can only read their own org's rows.
-- ---------------------------------------------------------------------------
create function private.school_agreement_version()
returns text
language sql
immutable
set search_path = ''
as $$
  select '2026-12';
$$;

create table public.school_agreements (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations on delete cascade,
  version     text not null check (char_length(version) between 1 and 32),
  accepted_by uuid references public.profiles on delete set null,
  accepted_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, version)
);
create trigger set_updated_at before update on public.school_agreements
  for each row execute function private.set_updated_at();
create index school_agreements_accepted_by on public.school_agreements (accepted_by);

create table public.student_attestations (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.organizations on delete cascade,
  invitation_id     uuid not null unique references public.organization_invitations on delete restrict,
  user_id           uuid references public.profiles on delete cascade,  -- set on acceptance
  basis             text not null check (basis in ('guardian_consent_held_by_school', 'school_legal_basis')),
  school_reference  text check (char_length(school_reference) <= 64),   -- the school's own file id
  attested_by       uuid not null references public.profiles on delete restrict,
  attested_at       timestamptz not null default now(),
  agreement_version text not null,
  statement_version text not null check (char_length(statement_version) between 1 and 32),
  revoked_at        timestamptz,
  revoked_by        uuid references public.profiles on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (revoked_by is null or revoked_at is not null)
);
create trigger set_updated_at before update on public.student_attestations
  for each row execute function private.set_updated_at();
create unique index one_active_attestation
  on public.student_attestations (org_id, user_id) where user_id is not null and revoked_at is null;
create index student_attestations_user on public.student_attestations (user_id);
create index student_attestations_attested_by on public.student_attestations (attested_by);
create index student_attestations_revoked_by on public.student_attestations (revoked_by);

-- Audit entries may now point at attestations.
alter table public.audit_logs drop constraint audit_logs_target_type_check;
alter table public.audit_logs add constraint audit_logs_target_type_check
  check (target_type in ('organization', 'membership', 'invitation', 'classroom', 'user', 'attestation'));

-- ---------------------------------------------------------------------------
-- Feature flags. minor_onboarding turns on the school-attested path for under-age students.
-- A production database refuses to enable it unless Uzbekistan's reviewed, non-placeholder
-- age rule allows school attestation (U4 production switch).
-- ---------------------------------------------------------------------------
create table private.feature_flags (
  name       text primary key check (name in ('minor_onboarding')),
  enabled    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.feature_flags enable row level security;
create trigger set_updated_at before update on private.feature_flags
  for each row execute function private.set_updated_at();

create function private.guard_feature_flags()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.name = 'minor_onboarding' and new.enabled
     and private.deployment_environment() = 'production'
     and not exists (select 1 from public.age_rules r
                      where r.country_code = 'UZ' and not r.is_placeholder
                        and r.school_attestation_ok and r.next_review_due >= current_date) then
    raise exception 'minor_onboarding_not_reviewed' using errcode = '42501';
  end if;
  return new;
end
$$;
create trigger guard_feature_flags before insert or update on private.feature_flags
  for each row execute function private.guard_feature_flags();
insert into private.feature_flags (name, enabled) values ('minor_onboarding', false);

create function private.feature_enabled(p_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select enabled from private.feature_flags where name = p_name), false);
$$;

-- ---------------------------------------------------------------------------
-- The age gate learns the school_invite path. Below the consent age it returns
-- ok_school_attested only when minor onboarding is on, the country allows school
-- attestation, and that exact invitation is a pending student invitation of a live,
-- non-personal organization in the same country with the current school agreement and an
-- unrevoked attestation.
-- ---------------------------------------------------------------------------
drop function private.registration_allowed(text, date, text);
create function private.registration_allowed(
  p_country text, p_birth_month date, p_path text default 'self', p_invitation uuid default null)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_rule public.age_rules;
  v_age int;
begin
  if p_path not in ('self', 'school_invite') then
    raise exception 'unknown registration path: %', p_path using errcode = '22023';
  end if;
  if p_country is null or p_country !~ '^[A-Z]{2}$'
     or p_birth_month is null
     or p_birth_month <> date_trunc('month', p_birth_month)::date
     or p_birth_month > current_date
     or p_birth_month < (current_date - interval '120 years') then
    return 'invalid_declaration';
  end if;

  v_rule := private.valid_age_rule(p_country::char(2));
  if v_rule.country_code is null then
    return 'country_not_reviewed';
  end if;

  -- Only the month is known, so count the birthday as the last day of that month.
  v_age := extract(year from age(current_date, (p_birth_month + interval '1 month - 1 day')::date));
  if v_age >= v_rule.digital_consent_age then
    return 'ok';
  end if;

  if p_path = 'school_invite' and p_invitation is not null
     and v_rule.school_attestation_ok
     and private.feature_enabled('minor_onboarding')
     and exists (
       select 1
         from public.organization_invitations i
         join public.organizations o on o.id = i.org_id
         join public.student_attestations a on a.invitation_id = i.id and a.revoked_at is null
        where i.id = p_invitation
          and i.role = 'student'
          and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
          and o.deleted_at is null and o.type <> 'personal'
          and o.country_code = p_country
          and exists (select 1 from public.school_agreements g
                       where g.org_id = o.id and g.version = private.school_agreement_version())) then
    return 'ok_school_attested';
  end if;
  return 'below_consent_age';
end
$$;
revoke execute on function private.registration_allowed(text, date, text, uuid) from public, anon, authenticated;

-- Eligibility can now be decided on the school path, for one invitation.
drop function private.apply_eligibility(uuid, text, date);
create function private.apply_eligibility(
  p_user uuid, p_country text, p_birth_month date, p_invitation uuid default null)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_result text := private.registration_allowed(
    p_country, p_birth_month,
    case when p_invitation is null then 'self' else 'school_invite' end, p_invitation);
begin
  if v_result = 'invalid_declaration' then
    return v_result;  -- nothing is stored; the user can correct the form
  end if;
  update public.account_state
     set residence_country      = p_country,
         birth_month            = p_birth_month,
         age_basis              = case when v_result = 'ok_school_attested'
                                       then 'school_attested' else 'self_declared' end,
         age_declared_at        = now(),
         eligibility            = case when v_result in ('ok', 'ok_school_attested')
                                       then 'eligible' else 'rejected' end,
         eligibility_reason     = v_result,
         eligibility_checked_at = now()
   where user_id = p_user and eligibility = 'pending';
  if not found then
    raise exception 'eligibility already decided' using errcode = '42501';
  end if;
  return v_result;
end
$$;
revoke execute on function private.apply_eligibility(uuid, text, date, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Shared checks
-- ---------------------------------------------------------------------------
create function private.invitation_token_hash(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.sha256(convert_to(p_token, 'UTF8'));
$$;
revoke execute on function private.invitation_token_hash(text) from public, anon, authenticated;

-- Signed in at the required assurance level; returns the caller.
create function private.assert_signed_in()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or not private.mfa_satisfied() then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  return v_user;
end
$$;
revoke execute on function private.assert_signed_in() from public, anon, authenticated;

-- The caller is an active admin of the organization (read from the table, never from input).
create function private.assert_org_admin(p_org uuid)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
  if p_org is null or not private.is_active_member(p_org, v_user, '{institution_admin}') then
    raise exception 'not_org_admin' using errcode = '42501';
  end if;
  return v_user;
end
$$;
revoke execute on function private.assert_org_admin(uuid) from public, anon, authenticated;

create function private.assert_aal2()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_aal2() then
    raise exception 'aal2_required' using errcode = '42501';
  end if;
end
$$;
revoke execute on function private.assert_aal2() from public, anon, authenticated;

-- Joins p_user to the invitation's organization. Shared by accept_invitation and the
-- eligibility step. Every check is repeated here, so neither caller can skip one.
create function private.join_by_invitation(p_user uuid, p_token text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_inv public.organization_invitations;
  v_org public.organizations;
  v_state public.account_state;
  v_email text;
  v_result text;
begin
  if p_token is null or char_length(p_token) not between 32 and 128 then
    raise exception 'invitation_invalid' using errcode = '22023';
  end if;
  select * into v_inv from public.organization_invitations
   where token_hash = private.invitation_token_hash(p_token)
   for update;
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.revoked_at is not null then
    raise exception 'invitation_invalid' using errcode = '22023';
  end if;
  select * into v_org from public.organizations where id = v_inv.org_id;
  if v_org.deleted_at is not null then
    raise exception 'invitation_invalid' using errcode = '22023';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'invitation_expired' using errcode = '22023';
  end if;

  -- Bound to the invited address: the caller's verified email must match.
  select u.email into v_email from auth.users u
   where u.id = p_user and u.email_confirmed_at is not null;
  if v_email is null or lower(v_email) <> lower(v_inv.email::text) then
    raise exception 'invitation_email_mismatch' using errcode = '42501';
  end if;

  select * into v_state from public.account_state where user_id = p_user;
  if v_state.eligibility is distinct from 'eligible' then
    raise exception 'not_eligible' using errcode = '42501';
  end if;
  -- T5: re-checked against the current rules on every acceptance.
  v_result := private.registration_allowed(v_state.residence_country, v_state.birth_month,
                                           'school_invite', v_inv.id);
  if v_result not in ('ok', 'ok_school_attested') then
    raise exception '%', v_result using errcode = '42501';
  end if;
  -- Staff roles are for people at or above the consent age on their own declaration.
  if v_inv.role <> 'student' and v_result <> 'ok' then
    raise exception 'not_eligible' using errcode = '42501';
  end if;

  if exists (select 1 from public.organization_members m
              where m.org_id = v_inv.org_id and m.user_id = p_user and m.role = v_inv.role
                and m.status = 'active' and (m.expires_at is null or m.expires_at > now())) then
    raise exception 'already_member' using errcode = '23505';
  end if;

  if v_result = 'ok_school_attested' then
    begin
      update public.student_attestations set user_id = p_user
       where invitation_id = v_inv.id and revoked_at is null;
    exception when unique_violation then
      raise exception 'already_attested' using errcode = '23505';
    end;
    update public.account_state set age_basis = 'school_attested' where user_id = p_user;
  end if;

  insert into public.organization_members as m (org_id, user_id, role)
  values (v_inv.org_id, p_user, v_inv.role)
  on conflict (org_id, user_id, role) do update
    set status = 'active', joined_at = now(), expires_at = null, revoked_at = null, revoked_by = null;

  update public.organization_invitations
     set accepted_at = now(), accepted_by = p_user
   where id = v_inv.id;
  perform private.audit('invitation.accepted', v_inv.org_id, 'invitation', v_inv.id,
                        jsonb_build_object('role', v_inv.role));
  return v_inv.org_id;
end
$$;
revoke execute on function private.join_by_invitation(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
-- Invites someone by email. Returns the raw token once; only its hash is stored.
create function public.invite_member(
  p_org uuid, p_email text, p_role public.org_role, p_valid_days int default 7)
returns table (invitation_id uuid, token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_org_admin(p_org);
  v_org public.organizations;
  v_email text := lower(btrim(p_email));
  v_token text;
  v_id uuid;
begin
  select * into v_org from public.organizations where id = p_org;
  if v_org.type = 'personal' and p_role <> 'student' then
    raise exception 'personal_org_students_only' using errcode = '22023';
  end if;
  if p_role = 'institution_admin' then
    perform private.assert_aal2();
  end if;
  if p_valid_days is null or p_valid_days not between 1 and 14 then
    raise exception 'invalid_expiry' using errcode = '22023';
  end if;
  if v_email is null or char_length(v_email) > 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if (private.valid_age_rule(v_org.country_code)).country_code is null then
    raise exception 'country_not_reviewed' using errcode = '22023';
  end if;
  if (select count(*) from public.organization_invitations
       where org_id = p_org and created_at > now() - interval '1 hour') >= 50 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  if exists (select 1 from public.organization_members m
               join auth.users u on u.id = m.user_id
              where m.org_id = p_org and m.role = p_role and m.status = 'active'
                and (m.expires_at is null or m.expires_at > now())
                and lower(u.email) = v_email) then
    raise exception 'already_member' using errcode = '23505';
  end if;

  -- Close an expired open invitation for the same address and role.
  update public.organization_invitations
     set revoked_at = now()
   where org_id = p_org and email = v_email and role = p_role
     and accepted_at is null and revoked_at is null and expires_at <= now();

  v_token := translate(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+/', '-_');
  begin
    insert into public.organization_invitations (org_id, email, role, token_hash, expires_at, invited_by)
    values (p_org, v_email, p_role, private.invitation_token_hash(v_token),
            now() + make_interval(days => p_valid_days), v_user)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'invitation_pending' using errcode = '23505';
  end;
  perform private.audit('invitation.created', p_org, 'invitation', v_id,
                        jsonb_build_object('role', p_role));
  return query select v_id, v_token;
end
$$;
revoke execute on function public.invite_member(uuid, text, public.org_role, int) from public, anon;
grant execute on function public.invite_member(uuid, text, public.org_role, int) to authenticated;

create function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.organization_invitations;
  v_user uuid;
begin
  select * into v_inv from public.organization_invitations where id = p_invitation for update;
  v_user := private.assert_org_admin(v_inv.org_id);  -- also refuses unknown ids
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at <= now() then
    raise exception 'invitation_not_pending' using errcode = '22023';
  end if;
  update public.organization_invitations
     set revoked_at = now(), revoked_by = v_user
   where id = v_inv.id;
  perform private.audit('invitation.revoked', v_inv.org_id, 'invitation', v_inv.id,
                        jsonb_build_object('role', v_inv.role));
end
$$;
revoke execute on function public.revoke_invitation(uuid) from public, anon;
grant execute on function public.revoke_invitation(uuid) to authenticated;

-- The invited user, signed in with the invited, verified email, accepts.
create function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.join_by_invitation(private.assert_signed_in(), p_token);
end
$$;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;

create function public.change_member_role(p_member uuid, p_role public.org_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.organization_members;
  v_org public.organizations;
  v_state public.account_state;
  v_user uuid;
begin
  select * into v_m from public.organization_members where id = p_member for update;
  v_user := private.assert_org_admin(v_m.org_id);
  if v_m.user_id = v_user then
    raise exception 'cannot_target_self' using errcode = '42501';
  end if;
  if v_m.status <> 'active' or (v_m.expires_at is not null and v_m.expires_at <= now()) then
    raise exception 'membership_not_active' using errcode = '22023';
  end if;
  if p_role is null or v_m.role = p_role then
    return;
  end if;
  select * into v_org from public.organizations where id = v_m.org_id;
  if v_org.type = 'personal' then
    raise exception 'personal_org_students_only' using errcode = '22023';
  end if;
  if p_role = 'institution_admin' or v_m.role = 'institution_admin' then
    perform private.assert_aal2();
  end if;
  if p_role <> 'student' then
    select * into v_state from public.account_state where user_id = v_m.user_id;
    if private.registration_allowed(v_state.residence_country, v_state.birth_month, 'self') <> 'ok' then
      raise exception 'not_eligible' using errcode = '42501';
    end if;
  end if;
  begin
    update public.organization_members set role = p_role where id = v_m.id;
  exception when unique_violation then
    raise exception 'already_member' using errcode = '23505';
  end;
  perform private.audit('membership.role_changed', v_m.org_id, 'membership', v_m.id,
                        jsonb_build_object('old_role', v_m.role, 'new_role', p_role));
end
$$;
revoke execute on function public.change_member_role(uuid, public.org_role) from public, anon;
grant execute on function public.change_member_role(uuid, public.org_role) to authenticated;

create function public.revoke_membership(p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.organization_members;
  v_user uuid;
begin
  select * into v_m from public.organization_members where id = p_member for update;
  v_user := private.assert_org_admin(v_m.org_id);
  if v_m.user_id = v_user then
    raise exception 'cannot_target_self' using errcode = '42501';
  end if;
  if v_m.status not in ('active', 'suspended') then
    raise exception 'membership_not_active' using errcode = '22023';
  end if;
  if v_m.role = 'institution_admin' then
    perform private.assert_aal2();
  end if;
  update public.organization_members
     set status = 'revoked', revoked_at = now(), revoked_by = v_user
   where id = v_m.id;
  perform private.audit('membership.revoked', v_m.org_id, 'membership', v_m.id,
                        jsonb_build_object('role', v_m.role, 'old_status', v_m.status,
                                           'new_status', 'revoked'));
end
$$;
revoke execute on function public.revoke_membership(uuid) from public, anon;
grant execute on function public.revoke_membership(uuid) to authenticated;

-- The caller leaves every role they hold in the organization. Learning data stays with them.
create function public.leave_organization(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
  v_org public.organizations;
  v_count int;
begin
  select * into v_org from public.organizations where id = p_org;
  if v_org.personal_owner_id = v_user then
    raise exception 'personal_owner_cannot_leave' using errcode = '22023';
  end if;
  if v_org.type <> 'personal'
     and private.is_active_member(p_org, v_user, '{institution_admin}')
     and not exists (select 1 from public.organization_members m
                      where m.org_id = p_org and m.user_id <> v_user
                        and m.role = 'institution_admin' and m.status = 'active'
                        and (m.expires_at is null or m.expires_at > now())) then
    raise exception 'last_admin' using errcode = '23514';
  end if;
  update public.organization_members
     set status = 'left', revoked_at = now(), revoked_by = null
   where org_id = p_org and user_id = v_user and status in ('active', 'suspended');
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'not_member' using errcode = '22023';
  end if;
  perform private.audit('membership.left', p_org, 'user', v_user,
                        jsonb_build_object('count', v_count, 'new_status', 'left'));
end
$$;
revoke execute on function public.leave_organization(uuid) from public, anon;
grant execute on function public.leave_organization(uuid) to authenticated;

-- U4: a named admin, with MFA, attests one pending student invitation.
create function public.attest_student(
  p_invitation uuid, p_basis text, p_school_reference text, p_statement_version text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.organization_invitations;
  v_org public.organizations;
  v_rule public.age_rules;
  v_user uuid;
  v_id uuid;
begin
  select * into v_inv from public.organization_invitations where id = p_invitation for update;
  v_user := private.assert_org_admin(v_inv.org_id);
  perform private.assert_aal2();
  if v_inv.role <> 'student' or v_inv.accepted_at is not null or v_inv.revoked_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'invitation_not_pending' using errcode = '22023';
  end if;
  select * into v_org from public.organizations where id = v_inv.org_id;
  if v_org.type = 'personal' then
    raise exception 'school_only' using errcode = '22023';
  end if;
  if not exists (select 1 from public.school_agreements
                  where org_id = v_org.id and version = private.school_agreement_version()) then
    raise exception 'no_school_agreement' using errcode = '42501';
  end if;
  v_rule := private.valid_age_rule(v_org.country_code);
  if v_rule.country_code is null or not v_rule.school_attestation_ok then
    raise exception 'attestation_not_allowed' using errcode = '42501';
  end if;
  begin
    insert into public.student_attestations
      (org_id, invitation_id, basis, school_reference, attested_by, agreement_version, statement_version)
    values (v_org.id, v_inv.id, p_basis, nullif(btrim(p_school_reference), ''), v_user,
            private.school_agreement_version(), p_statement_version)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_attested' using errcode = '23505';
  end;
  perform private.audit('attestation.created', v_org.id, 'attestation', v_id,
                        jsonb_build_object('invitation_id', v_inv.id));
  return v_id;
end
$$;
revoke execute on function public.attest_student(uuid, text, text, text) from public, anon;
grant execute on function public.attest_student(uuid, text, text, text) to authenticated;

-- Withdrawing an attestation suspends that student's membership in the organization at once.
create function public.revoke_attestation(p_attestation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.student_attestations;
  v_user uuid;
begin
  select * into v_a from public.student_attestations where id = p_attestation for update;
  v_user := private.assert_org_admin(v_a.org_id);
  if v_a.revoked_at is not null then
    raise exception 'attestation_not_active' using errcode = '22023';
  end if;
  update public.student_attestations set revoked_at = now(), revoked_by = v_user where id = v_a.id;
  if v_a.user_id is not null then
    update public.organization_members
       set status = 'suspended'
     where org_id = v_a.org_id and user_id = v_a.user_id and role = 'student' and status = 'active';
  end if;
  perform private.audit('attestation.revoked', v_a.org_id, 'attestation', v_a.id,
                        jsonb_build_object('invitation_id', v_a.invitation_id));
end
$$;
revoke execute on function public.revoke_attestation(uuid) from public, anon;
grant execute on function public.revoke_attestation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The eligibility step can carry an invitation token (school path, U4). With a token the
-- declaration and the join happen in one transaction, so a minor never becomes eligible
-- without the membership their attestation is for.
-- ---------------------------------------------------------------------------
drop function public.complete_eligibility(text, date, boolean);
create function public.complete_eligibility(
  p_country text,
  p_birth_month date,
  p_terms_accepted boolean,
  p_invite_token text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_invitation uuid;
  v_result text;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_terms_accepted is not true then
    return 'terms_not_accepted';
  end if;
  if p_invite_token is not null then
    select id into v_invitation from public.organization_invitations
     where token_hash = private.invitation_token_hash(p_invite_token);
    if v_invitation is null then
      raise exception 'invitation_invalid' using errcode = '22023';
    end if;
  end if;
  v_result := private.apply_eligibility(v_user, p_country, p_birth_month, v_invitation);
  if v_result in ('ok', 'ok_school_attested') then
    insert into public.consent_records (user_id, purpose, policy_version, granted, created_at)
    select v_user, p.purpose, p.version, true, clock_timestamp()
      from private.policy_versions p
     where p.purpose in ('terms', 'privacy');
    if p_invite_token is not null then
      perform private.join_by_invitation(v_user, p_invite_token);
    end if;
  end if;
  return v_result;
end
$$;
revoke execute on function public.complete_eligibility(text, date, boolean, text) from public, anon;
grant execute on function public.complete_eligibility(text, date, boolean, text) to authenticated;

comment on function public.complete_eligibility(text, date, boolean, text) is
  'Eligibility step (T5, U4): declares country and birth month once and accepts the terms; with an invite token it also joins that organization. Returns ok, ok_school_attested, terms_not_accepted, invalid_declaration, country_not_reviewed or below_consent_age.';

-- ---------------------------------------------------------------------------
-- Row Level Security: read-only for organization admins; every write goes through the RPCs.
-- ---------------------------------------------------------------------------
alter table public.organization_invitations enable row level security;
alter table public.school_agreements enable row level security;
alter table public.student_attestations enable row level security;

grant select (id, org_id, email, role, expires_at, invited_by, accepted_at, accepted_by,
              revoked_at, revoked_by, created_at, updated_at)
  on public.organization_invitations to authenticated;
grant select on public.school_agreements to authenticated;
grant select on public.student_attestations to authenticated;

create policy organization_invitations_select on public.organization_invitations
  for select to authenticated using ((select private.is_org_admin(org_id)));
create policy school_agreements_select on public.school_agreements
  for select to authenticated using ((select private.is_org_admin(org_id)));
create policy student_attestations_select on public.student_attestations
  for select to authenticated using ((select private.is_org_admin(org_id)));

create policy organization_invitations_mfa on public.organization_invitations as restrictive
  for all to authenticated using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy school_agreements_mfa on public.school_agreements as restrictive
  for all to authenticated using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy student_attestations_mfa on public.student_attestations as restrictive
  for all to authenticated using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
