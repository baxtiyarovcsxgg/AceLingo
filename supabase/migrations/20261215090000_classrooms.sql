-- Task 1.18: classrooms, classroom members, classroom_role and can_teach_student
-- (architecture R2, R3, section 7). Classroom access ends with the organization membership:
-- every classroom policy goes through private.classroom_role, which re-checks the classroom,
-- the organization and the caller's organization role on every query.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.classrooms (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  language_code   text not null references public.languages on delete restrict,
  framework_code  text,
  target_level_id uuid,
  archived_at     timestamptz,
  created_by      uuid references public.profiles on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, org_id),  -- target of the composite foreign key from classroom_members
  foreign key (language_code, framework_code)
    references public.language_frameworks (language_code, framework_code) on delete restrict,
  foreign key (framework_code, target_level_id)
    references public.proficiency_levels (framework_code, id) on delete restrict,
  check (target_level_id is null or framework_code is not null)
);
create trigger set_updated_at before update on public.classrooms
  for each row execute function private.set_updated_at();
create index classrooms_org on public.classrooms (org_id) where archived_at is null;
create index classrooms_org_all on public.classrooms (org_id);
create index classrooms_language on public.classrooms (language_code, framework_code);
create index classrooms_level on public.classrooms (framework_code, target_level_id);
create index classrooms_created_by on public.classrooms (created_by);

create table public.classroom_members (
  classroom_id uuid not null,
  org_id       uuid not null,
  user_id      uuid not null references public.profiles on delete cascade,
  role         text not null check (role in ('teacher', 'student')),
  status       text not null default 'active' check (status in ('active', 'removed')),
  removed_at   timestamptz,
  added_by     uuid references public.profiles on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (classroom_id, user_id, role),
  -- The database itself refuses a member whose org_id differs from the classroom's.
  foreign key (classroom_id, org_id) references public.classrooms (id, org_id) on delete cascade,
  check ((status = 'removed') = (removed_at is not null))
);
create trigger set_updated_at before update on public.classroom_members
  for each row execute function private.set_updated_at();
create index classroom_members_user on public.classroom_members (user_id, status);
create index classroom_members_classroom_org on public.classroom_members (classroom_id, org_id);
create index classroom_members_added_by on public.classroom_members (added_by);

-- ---------------------------------------------------------------------------
-- Helpers (R3)
-- ---------------------------------------------------------------------------
-- The user's role in a classroom, or null. Requires an active classroom membership, a live
-- classroom, a live organization, and an active, unexpired organization membership with a
-- matching role (teacher or institution_admin for a classroom teacher, student for a student).
create function private.classroom_role(p_classroom uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select cm.role
    from public.classroom_members cm
    join public.classrooms c on c.id = cm.classroom_id and c.org_id = cm.org_id
                            and c.archived_at is null
   where cm.classroom_id = p_classroom and cm.user_id = p_user and cm.status = 'active'
     and private.is_active_member(cm.org_id, p_user,
           case cm.role when 'teacher' then '{teacher,institution_admin}'::public.org_role[]
                        else '{student}'::public.org_role[] end)
   order by cm.role = 'teacher' desc
   limit 1;
$$;

-- The caller teaches the student in some live classroom (optionally of one organization).
create function private.can_teach_student(p_student uuid, p_org uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.classroom_members t
      join public.classroom_members s
        on s.classroom_id = t.classroom_id and s.org_id = t.org_id
     where t.user_id = (select auth.uid()) and t.role = 'teacher' and t.status = 'active'
       and s.user_id = p_student and s.role = 'student' and s.status = 'active'
       and (p_org is null or t.org_id = p_org)
       and private.classroom_role(t.classroom_id, t.user_id) = 'teacher'
       and private.classroom_role(s.classroom_id, s.user_id) = 'student');
$$;

-- R2: who may see someone's profile (display name and avatar only). Admins of an
-- organization where both are active members; people who share a live classroom.
create function private.can_see_profile(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1
             from public.organization_members a
            where a.user_id = (select auth.uid()) and a.role = 'institution_admin'
              and private.is_active_member(a.org_id, a.user_id, '{institution_admin}')
              and private.is_active_member(a.org_id, p_user, '{student,teacher,institution_admin}'))
      or exists (
           select 1
             from public.classroom_members me
             join public.classroom_members other on other.classroom_id = me.classroom_id
            where me.user_id = (select auth.uid()) and me.status = 'active'
              and other.user_id = p_user and other.status = 'active'
              and private.classroom_role(me.classroom_id, me.user_id) is not null
              and private.classroom_role(other.classroom_id, other.user_id) is not null);
$$;

revoke execute on function private.classroom_role(uuid, uuid) from public, anon;
revoke execute on function private.can_teach_student(uuid, uuid) from public, anon;
revoke execute on function private.can_see_profile(uuid) from public, anon;
grant execute on function private.classroom_role(uuid, uuid) to authenticated;
grant execute on function private.can_teach_student(uuid, uuid) to authenticated;
grant execute on function private.can_see_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Leaving or losing an organization role removes the matching classroom memberships, so a
-- later re-join does not silently restore old classes. (classroom_role already refuses them
-- at read time; this keeps the rows honest.)
-- ---------------------------------------------------------------------------
create function private.prune_classroom_memberships()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status not in ('revoked', 'left') and new.role = old.role then
    return null;
  end if;
  update public.classroom_members cm
     set status = 'removed', removed_at = now()
   where cm.org_id = coalesce(new.org_id, old.org_id)
     and cm.user_id = coalesce(new.user_id, old.user_id)
     and cm.status = 'active'
     and not private.is_active_member(cm.org_id, cm.user_id,
           case cm.role when 'teacher' then '{teacher,institution_admin}'::public.org_role[]
                        else '{student}'::public.org_role[] end);
  return null;
end
$$;
create trigger prune_classroom_memberships
  after update of status, role or delete on public.organization_members
  for each row execute function private.prune_classroom_memberships();

-- Teachers may rename their classroom; everything else is for organization admins.
create function private.guard_classroom_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.org_id <> old.org_id then
    raise exception 'org_id is immutable' using errcode = '42501';
  end if;
  -- Applies to API users; server-side maintenance (postgres, service role) is not limited.
  if current_user = 'authenticated' and not private.is_org_admin(old.org_id)
     and (new.language_code, new.framework_code, new.target_level_id, new.archived_at)
         is distinct from (old.language_code, old.framework_code, old.target_level_id, old.archived_at) then
    raise exception 'not_org_admin' using errcode = '42501';
  end if;
  return new;
end
$$;
create trigger guard_classroom_update before update on public.classrooms
  for each row execute function private.guard_classroom_update();

-- Classroom creation and archiving are audited.
create function private.audit_classroom()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.audit('classroom.created', new.org_id, 'classroom', new.id, '{}'::jsonb);
  elsif new.archived_at is distinct from old.archived_at then
    perform private.audit(case when new.archived_at is null then 'classroom.restored'
                               else 'classroom.archived' end,
                          new.org_id, 'classroom', new.id, '{}'::jsonb);
  end if;
  return null;
end
$$;
revoke execute on function private.audit_classroom() from public, anon, authenticated;
create trigger audit_classroom after insert or update of archived_at on public.classrooms
  for each row execute function private.audit_classroom();

-- ---------------------------------------------------------------------------
-- RPC: add or remove a classroom member
-- ---------------------------------------------------------------------------
create function public.set_classroom_member(
  p_classroom uuid, p_user uuid, p_role text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := private.assert_signed_in();
  v_class public.classrooms;
  v_is_admin boolean;
  v_old text;
begin
  select * into v_class from public.classrooms where id = p_classroom;
  if v_class.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_is_admin := private.is_active_member(v_class.org_id, v_caller, '{institution_admin}');
  -- Admins of the organization manage everyone; a teacher of this classroom manages students.
  if not v_is_admin
     and not coalesce(p_role = 'student' and private.classroom_role(p_classroom, v_caller) = 'teacher', false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('teacher', 'student') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if v_class.archived_at is not null then
    raise exception 'classroom_archived' using errcode = '22023';
  end if;

  select status into v_old from public.classroom_members
   where classroom_id = p_classroom and user_id = p_user and role = p_role
   for update;

  if p_active then
    -- The person must already hold the matching organization role (T5 ran when they joined).
    if not private.is_active_member(v_class.org_id, p_user,
             case p_role when 'teacher' then '{teacher,institution_admin}'::public.org_role[]
                         else '{student}'::public.org_role[] end) then
      raise exception 'not_org_member' using errcode = '22023';
    end if;
    if v_old = 'active' then
      return;
    end if;
    insert into public.classroom_members (classroom_id, org_id, user_id, role, added_by)
    values (p_classroom, v_class.org_id, p_user, p_role, v_caller)
    on conflict (classroom_id, user_id, role) do update
      set status = 'active', removed_at = null, added_by = excluded.added_by;
    perform private.audit('classroom.member_added', v_class.org_id, 'user', p_user,
                          jsonb_build_object('classroom_id', p_classroom, 'role', p_role));
  else
    if v_old is distinct from 'active' then
      return;
    end if;
    update public.classroom_members set status = 'removed', removed_at = now()
     where classroom_id = p_classroom and user_id = p_user and role = p_role;
    perform private.audit('classroom.member_removed', v_class.org_id, 'user', p_user,
                          jsonb_build_object('classroom_id', p_classroom, 'role', p_role));
  end if;
end
$$;
revoke execute on function public.set_classroom_member(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.set_classroom_member(uuid, uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.classrooms enable row level security;
alter table public.classroom_members enable row level security;

grant select on public.classrooms to authenticated;
grant insert (org_id, name, language_code, framework_code, target_level_id) on public.classrooms to authenticated;
grant update (name, language_code, framework_code, target_level_id, archived_at) on public.classrooms to authenticated;
grant select on public.classroom_members to authenticated;

-- Archived classrooms stay readable by admins only (classroom_role ignores them).
create policy classrooms_select on public.classrooms for select to authenticated
  using ((select private.is_org_admin(org_id))
         or (select private.classroom_role(id, (select auth.uid()))) is not null);
create policy classrooms_insert_admin on public.classrooms for insert to authenticated
  with check ((select private.is_org_admin(org_id)));
create policy classrooms_update on public.classrooms for update to authenticated
  using ((select private.is_org_admin(org_id))
         or (select private.classroom_role(id, (select auth.uid()))) = 'teacher')
  with check ((select private.is_org_admin(org_id))
              or (select private.classroom_role(id, (select auth.uid()))) = 'teacher');

create policy classroom_members_select on public.classroom_members for select to authenticated
  using ((select private.is_org_admin(org_id))
         or (select private.classroom_role(classroom_id, (select auth.uid()))) is not null);

-- Teachers see the organization membership of the students they teach there.
create policy organization_members_select_taught on public.organization_members
  for select to authenticated
  using (role = 'student' and (select private.can_teach_student(user_id, org_id)));

-- R2: profiles of people one shares an organization (as its admin) or a classroom with.
create policy profiles_select_shared on public.profiles for select to authenticated
  using ((select private.can_see_profile(id)));

create policy classrooms_mfa on public.classrooms as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy classroom_members_mfa on public.classroom_members as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));

-- created_by is set by the server, never by the client.
create function private.set_classroom_creator()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_by := auth.uid();
  new.name := btrim(new.name);
  return new;
end
$$;
create trigger set_classroom_creator before insert on public.classrooms
  for each row execute function private.set_classroom_creator();
