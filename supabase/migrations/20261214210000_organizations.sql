-- Task 1.16: organizations, memberships, helper functions, create_organization,
-- ensure_personal_organization (architecture section 7, T5, R7).
-- Memberships are read-only through RLS: only the definer functions below (and the RPCs of
-- task 1.17) write them, each re-checking the caller and writing an audit row.

create type public.org_type as enum ('school', 'language_school', 'company', 'other', 'personal');
create type public.org_role as enum ('student', 'teacher', 'institution_admin');
create type public.membership_status as enum ('active', 'suspended', 'revoked', 'left');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug extensions.citext not null unique
    constraint organizations_slug_format check (slug ~ '^[a-z0-9-]{3,48}$'),
  name text not null
    constraint organizations_name_length check (name = btrim(name) and char_length(name) between 1 and 120),
  type public.org_type not null,
  country_code char(2) not null
    constraint organizations_country_format check (country_code ~ '^[A-Z]{2}$'),
  personal_owner_id uuid unique references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  logo_path text,
  default_ui_locale text references public.ui_locales (code),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_personal_owner check ((type = 'personal') = (personal_owner_id is not null))
);
create index organizations_created_by_idx on public.organizations (created_by);
create index organizations_default_ui_locale_idx on public.organizations (default_ui_locale);
create trigger set_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null,
  status public.membership_status not null default 'active',
  joined_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id, role),
  constraint organization_members_revoked check ((status in ('revoked', 'left')) = (revoked_at is not null)),
  constraint organization_members_expiry check (expires_at is null or expires_at > joined_at)
);
create index organization_members_user_idx on public.organization_members (user_id);
create index organization_members_active_user_idx on public.organization_members (user_id)
  where status = 'active';
create index organization_members_active_role_idx on public.organization_members (org_id, role)
  where status = 'active';
create index organization_members_revoked_by_idx on public.organization_members (revoked_by);
create trigger set_updated_at before update on public.organization_members
  for each row execute function private.set_updated_at();

-- Platform admins: not exposed through the API, changed only by migration or secret-key CLI.
create table private.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index platform_admins_granted_by_idx on private.platform_admins (granted_by);
create trigger set_updated_at before update on private.platform_admins
  for each row execute function private.set_updated_at();
alter table private.platform_admins enable row level security;

-- Audit log (R7): no foreign keys, so rows outlive deleted users and organizations; metadata
-- holds ids, role names, statuses, counts and codes only, never names, emails or free text.
-- created_at is when the action happened. Monthly partitions arrive with the retention job.
create function private.audit_metadata_ok(p_metadata jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_metadata) = 'object'
     and not exists (
       select 1 from jsonb_object_keys(p_metadata) as k
        where k not in ('type', 'role', 'old_role', 'new_role', 'old_status', 'new_status',
                        'count', 'code', 'classroom_id', 'invitation_id'));
$$;
revoke execute on function private.audit_metadata_ok(jsonb) from public, anon;
grant execute on function private.audit_metadata_ok(jsonb) to authenticated;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  org_id uuid,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  target_type text check (target_type in ('organization', 'membership', 'invitation', 'classroom', 'user')),
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint audit_logs_metadata_keys check (private.audit_metadata_ok(metadata))
);
create index audit_logs_org_idx on public.audit_logs (org_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create trigger set_updated_at before update on public.audit_logs
  for each row execute function private.set_updated_at();
create trigger append_only before update or delete on public.audit_logs
  for each row execute function private.guard_append_only();

-- ---------------------------------------------------------------------------
-- Helpers (private, definer so RLS on memberships does not recurse)
-- ---------------------------------------------------------------------------
create function private.is_active_member(p_org uuid, p_user uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.organization_members m
      join public.organizations o on o.id = m.org_id and o.deleted_at is null
     where m.org_id = p_org and m.user_id = p_user
       and m.role = any (p_roles)
       and m.status = 'active'
       and (m.expires_at is null or m.expires_at > now()));
$$;

-- Caller shorthands used by policies.
create function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_active_member(p_org, (select auth.uid()),
                                  '{student,teacher,institution_admin}'::public.org_role[]);
$$;

create function private.is_org_admin(p_org uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_active_member(p_org, (select auth.uid()), '{institution_admin}'::public.org_role[]);
$$;

create function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_aal2()
     and exists (select 1 from private.platform_admins where user_id = (select auth.uid()));
$$;

revoke execute on function private.is_active_member(uuid, uuid, public.org_role[]) from public, anon;
revoke execute on function private.is_org_member(uuid) from public, anon;
revoke execute on function private.is_org_admin(uuid) from public, anon;
revoke execute on function private.is_platform_admin() from public, anon;
grant execute on function private.is_active_member(uuid, uuid, public.org_role[]) to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.is_org_admin(uuid) to authenticated;
grant execute on function private.is_platform_admin() to authenticated;

-- Writes one audit row. Called only from definer functions.
create function private.audit(
  p_action text, p_org uuid, p_target_type text, p_target uuid, p_metadata jsonb default '{}'::jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, org_id, action, target_type, target_id, metadata)
  values ((select auth.uid()), p_org, p_action, p_target_type, p_target, p_metadata);
$$;
revoke execute on function private.audit(text, uuid, text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Membership invariants, checked at commit (deferred), whatever wrote the rows:
--  * a non-personal, non-deleted organization always has an active institution_admin;
--  * in a personal organization only its owner can be institution_admin or teacher.
-- ---------------------------------------------------------------------------
create function private.check_membership_invariants()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_org public.organizations;
begin
  select * into v_org from public.organizations where id = coalesce(new.org_id, old.org_id);
  if v_org.id is null or v_org.deleted_at is not null then
    return null;  -- the organization is gone or being deleted
  end if;
  if v_org.type = 'personal' then
    if exists (select 1 from public.organization_members m
                where m.org_id = v_org.id and m.status = 'active'
                  and m.role in ('institution_admin', 'teacher')
                  and m.user_id <> v_org.personal_owner_id) then
      raise exception 'only the owner can teach or administer a personal organization'
        using errcode = '23514', constraint = 'personal_org_staff';
    end if;
  elsif not exists (select 1 from public.organization_members m
                     where m.org_id = v_org.id and m.role = 'institution_admin'
                       and m.status = 'active'
                       and (m.expires_at is null or m.expires_at > now())) then
    raise exception 'an organization must keep at least one active admin'
      using errcode = '23514', constraint = 'last_admin';
  end if;
  return null;
end
$$;
create constraint trigger membership_invariants
  after insert or update or delete on public.organization_members
  deferrable initially deferred
  for each row execute function private.check_membership_invariants();

-- ---------------------------------------------------------------------------
-- Row Level Security and grants
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.audit_logs enable row level security;

grant select on public.organizations to authenticated;
grant update (name, logo_path, default_ui_locale) on public.organizations to authenticated;
grant select on public.organization_members to authenticated;
grant select (id, actor_id, org_id, action, target_type, target_id, metadata, created_at, updated_at)
  on public.audit_logs to authenticated;

create policy organizations_select on public.organizations for select to authenticated
  using ((deleted_at is null and (select private.is_org_member(id))) or (select private.is_platform_admin()));
create policy organizations_update_admin on public.organizations for update to authenticated
  using (deleted_at is null and (select private.is_org_admin(id)))
  with check (deleted_at is null and (select private.is_org_admin(id)));

create policy organization_members_select on public.organization_members for select to authenticated
  using (user_id = (select auth.uid())
         or (select private.is_org_admin(org_id))
         or (select private.is_platform_admin()));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((org_id is not null and (select private.is_org_admin(org_id)))
         or (select private.is_platform_admin()));

-- MFA rule of task 1.15 on the new tables with user data.
create policy organizations_mfa on public.organizations as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy organization_members_mfa on public.organization_members as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy audit_logs_mfa on public.audit_logs as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
-- The caller must be signed in at the required level, eligible, and still pass the age gate
-- under the current rules (T5: every function writing memberships calls registration_allowed).
create function private.assert_can_join()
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
  select * into v_state from public.account_state where user_id = v_user;
  if v_state.eligibility is distinct from 'eligible'
     or private.registration_allowed(v_state.residence_country, v_state.birth_month, 'self') <> 'ok' then
    raise exception 'not_eligible' using errcode = '42501';
  end if;
  return v_user;
end
$$;
revoke execute on function private.assert_can_join() from public, anon, authenticated;

create function public.create_organization(
  p_name text, p_slug text, p_type public.org_type, p_country text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_can_join();
  v_org uuid;
begin
  if p_type = 'personal' then
    raise exception 'personal_not_allowed' using errcode = '22023';
  end if;
  if (private.valid_age_rule(upper(p_country)::char(2))).country_code is null then
    raise exception 'country_not_reviewed' using errcode = '22023';
  end if;
  if (select count(*) from public.organizations
       where created_by = v_user and created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  begin
    insert into public.organizations (slug, name, type, country_code, created_by)
    values (lower(btrim(p_slug)), btrim(p_name), p_type, upper(p_country), v_user)
    returning id into v_org;
  exception when unique_violation then
    raise exception 'slug_taken' using errcode = '23505';
  end;
  insert into public.organization_members (org_id, user_id, role) values (v_org, v_user, 'institution_admin');
  perform private.audit('organization.created', v_org, 'organization', v_org,
                        jsonb_build_object('type', p_type));
  return v_org;
end
$$;
revoke execute on function public.create_organization(text, text, public.org_type, text) from public, anon;
grant execute on function public.create_organization(text, text, public.org_type, text) to authenticated;

-- The caller's personal organization for teaching on their own: created once, then returned.
create function public.ensure_personal_organization()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_can_join();
  v_org uuid;
begin
  select id into v_org from public.organizations where personal_owner_id = v_user;
  if v_org is not null then
    return v_org;
  end if;

  insert into public.organizations (slug, name, type, country_code, personal_owner_id, created_by)
  select 'personal-' || left(replace(v_user::text, '-', ''), 16), p.display_name, 'personal',
         s.residence_country, v_user, v_user
    from public.profiles p
    join public.account_state s on s.user_id = p.id
   where p.id = v_user
  on conflict (personal_owner_id) do nothing
  returning id into v_org;
  if v_org is null then  -- created concurrently
    select id into v_org from public.organizations where personal_owner_id = v_user;
    return v_org;
  end if;

  insert into public.organization_members (org_id, user_id, role)
  values (v_org, v_user, 'institution_admin'), (v_org, v_user, 'teacher');
  perform private.audit('organization.created', v_org, 'organization', v_org,
                        jsonb_build_object('type', 'personal'));
  return v_org;
end
$$;
revoke execute on function public.ensure_personal_organization() from public, anon;
grant execute on function public.ensure_personal_organization() to authenticated;
