-- Task 1.19: learner languages, level history and the onboarding flow (architecture R6, S3,
-- section 10). Onboarding state lives in account_state and moves only through definer
-- functions that check the prerequisites of each step, so a closed browser resumes exactly
-- where the user left off and no step can be skipped by calling the API directly.

-- ---------------------------------------------------------------------------
-- Onboarding state: locale -> intent -> profile -> role_setup -> completed
-- ---------------------------------------------------------------------------
alter table public.account_state
  add column onboarding_intent text check (onboarding_intent in ('learn', 'teach', 'school'));

-- ---------------------------------------------------------------------------
-- learner_languages: one row per language a user learns; the current levels for fast reads.
-- Composite foreign keys keep framework and levels consistent with the language.
-- ---------------------------------------------------------------------------
create table public.learner_languages (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles on delete cascade,
  language_code      text not null,
  framework_code     text not null,
  self_level_id      uuid,
  placement_level_id uuid,
  is_primary         boolean not null default false,
  goals              jsonb not null default '{}'::jsonb check (jsonb_typeof(goals) = 'object'),
  status             text not null default 'active' check (status in ('active', 'paused', 'archived')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, language_code),
  unique (id, user_id),  -- target of the composite key from learner_level_events
  foreign key (language_code, framework_code)
    references public.language_frameworks (language_code, framework_code) on delete restrict,
  foreign key (framework_code, self_level_id)
    references public.proficiency_levels (framework_code, id) on delete restrict,
  foreign key (framework_code, placement_level_id)
    references public.proficiency_levels (framework_code, id) on delete restrict
);
create trigger set_updated_at before update on public.learner_languages
  for each row execute function private.set_updated_at();
create unique index one_primary_language on public.learner_languages (user_id) where is_primary;
create index learner_languages_language on public.learner_languages (language_code, framework_code);
create index learner_languages_self_level on public.learner_languages (framework_code, self_level_id);
create index learner_languages_placement_level on public.learner_languages (framework_code, placement_level_id);
-- S3: "remove a language" archives it; only the purge role deletes rows.
create trigger learner_languages_no_delete before delete on public.learner_languages
  for each row execute function private.guard_append_only();

-- ---------------------------------------------------------------------------
-- learner_level_events (R6): append-only history; learner_languages holds the current value.
-- ---------------------------------------------------------------------------
create table public.learner_level_events (
  id                  bigint generated always as identity primary key,
  learner_language_id uuid not null,
  user_id             uuid not null,  -- denormalised for RLS and indexes
  framework_code      text not null,
  level_id            uuid not null,
  kind                text not null check (kind in ('self_assessed', 'placement', 'teacher_assessed',
                                                    'course_completed', 'mock_exam')),
  source_org_id       uuid,
  recorded_by         uuid,
  evidence_ref        text check (char_length(evidence_ref) <= 200),
  recorded_at         timestamptz not null default clock_timestamp(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- S3: history survives ordinary deletion; only the purge removes it.
  foreign key (learner_language_id, user_id)
    references public.learner_languages (id, user_id) on delete restrict,
  foreign key (framework_code, level_id)
    references public.proficiency_levels (framework_code, id) on delete restrict
);
create trigger set_updated_at before update on public.learner_level_events
  for each row execute function private.set_updated_at();
create trigger append_only before update or delete on public.learner_level_events
  for each row execute function private.guard_append_only();
create index learner_level_events_language on public.learner_level_events (learner_language_id, recorded_at desc);
create index learner_level_events_language_user on public.learner_level_events (learner_language_id, user_id);
create index learner_level_events_level on public.learner_level_events (framework_code, level_id);
create index learner_level_events_user on public.learner_level_events (user_id);

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
-- The caller, signed in at the required level and past the age gate.
create function private.assert_eligible_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.assert_signed_in();
begin
  if not private.is_eligible() then
    raise exception 'not_eligible' using errcode = '42501';
  end if;
  return v_user;
end
$$;
revoke execute on function private.assert_eligible_user() from public, anon, authenticated;

-- Records the learner's own estimate of their level and updates the current value.
create function private.record_self_level(p_learner_language uuid, p_user uuid, p_level uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_framework text;
begin
  select framework_code into v_framework from public.learner_languages
   where id = p_learner_language and user_id = p_user;
  if not exists (select 1 from public.proficiency_levels
                  where id = p_level and framework_code = v_framework) then
    raise exception 'invalid_level' using errcode = '22023';
  end if;
  insert into public.learner_level_events (learner_language_id, user_id, framework_code, level_id, kind)
  values (p_learner_language, p_user, v_framework, p_level, 'self_assessed');
  update public.learner_languages set self_level_id = p_level where id = p_learner_language;
end
$$;
revoke execute on function private.record_self_level(uuid, uuid, uuid) from public, anon, authenticated;

-- Adds (or reactivates) a language the caller learns, in the language's default framework
-- unless another supported one is given, with an optional self-assessed level. The first
-- language becomes the primary one.
create function public.add_learner_language(
  p_language text, p_framework text default null, p_self_level uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
  v_framework text := p_framework;
  v_id uuid;
begin
  if not exists (select 1 from public.languages where code = p_language and is_learnable) then
    raise exception 'language_not_available' using errcode = '22023';
  end if;
  if v_framework is null then
    select framework_code into v_framework from public.language_frameworks
     where language_code = p_language and is_default;
  end if;
  if not exists (select 1 from public.language_frameworks
                  where language_code = p_language and framework_code = v_framework) then
    raise exception 'framework_not_available' using errcode = '22023';
  end if;
  if (select count(*) from public.learner_languages
       where user_id = v_user and status <> 'archived' and language_code <> p_language) >= 10 then
    raise exception 'too_many_languages' using errcode = '54000';
  end if;

  select id into v_id from public.learner_languages
   where user_id = v_user and language_code = p_language for update;
  if v_id is null then
    insert into public.learner_languages (user_id, language_code, framework_code, is_primary)
    values (v_user, p_language, v_framework,
            not exists (select 1 from public.learner_languages where user_id = v_user and is_primary))
    returning id into v_id;
  else
    -- Re-adding keeps the same row, so the history continues (S3). A framework change starts
    -- in the new framework; old events keep theirs.
    update public.learner_languages
       set status = 'active',
           framework_code = v_framework,
           self_level_id = case when framework_code = v_framework then self_level_id end,
           placement_level_id = case when framework_code = v_framework then placement_level_id end,
           is_primary = is_primary
             or not exists (select 1 from public.learner_languages
                             where user_id = v_user and is_primary and id <> v_id)
     where id = v_id;
  end if;

  if p_self_level is not null then
    perform private.record_self_level(v_id, v_user, p_self_level);
  end if;
  return v_id;
end
$$;
revoke execute on function public.add_learner_language(text, text, uuid) from public, anon;
grant execute on function public.add_learner_language(text, text, uuid) to authenticated;

create function public.set_self_level(p_learner_language uuid, p_level uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
begin
  if not exists (select 1 from public.learner_languages
                  where id = p_learner_language and user_id = v_user and status <> 'archived') then
    raise exception 'not_found' using errcode = '42501';
  end if;
  perform private.record_self_level(p_learner_language, v_user, p_level);
end
$$;
revoke execute on function public.set_self_level(uuid, uuid) from public, anon;
grant execute on function public.set_self_level(uuid, uuid) to authenticated;

-- Chooses what the user came for and moves on to the profile step.
create function public.choose_onboarding_intent(p_intent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
begin
  if p_intent is null or p_intent not in ('learn', 'teach', 'school') then
    raise exception 'invalid_intent' using errcode = '22023';
  end if;
  update public.account_state
     set onboarding_intent = p_intent, onboarding_step = 'profile'
   where user_id = v_user and onboarding_step in ('locale', 'intent', 'profile', 'role_setup');
  if not found then
    raise exception 'onboarding_completed' using errcode = '22023';
  end if;
end
$$;
revoke execute on function public.choose_onboarding_intent(text) from public, anon;
grant execute on function public.choose_onboarding_intent(text) to authenticated;

-- Moves to a step: back to any earlier step, or forward one step when its prerequisites hold.
-- Completing requires the result of the role-specific step: an active language (learn), the
-- personal organization (teach), or an organization the user administers (school).
create function public.set_onboarding_step(p_step text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
  v_state public.account_state;
  v_steps text[] := array['locale', 'intent', 'profile', 'role_setup', 'completed'];
  v_from int;
  v_to int;
  v_ready boolean;
begin
  select * into v_state from public.account_state where user_id = v_user for update;
  v_from := array_position(v_steps, v_state.onboarding_step);
  v_to := array_position(v_steps, p_step);
  if v_to is null then
    raise exception 'invalid_step' using errcode = '22023';
  end if;
  if v_state.onboarding_step = 'completed' then
    raise exception 'onboarding_completed' using errcode = '22023';
  end if;
  if v_to > v_from + 1 then
    raise exception 'step_skipped' using errcode = '22023';
  end if;
  if v_to > v_from then
    v_ready := case p_step
      when 'intent' then true
      when 'profile' then v_state.onboarding_intent is not null
      when 'role_setup' then v_state.onboarding_intent is not null
      when 'completed' then case v_state.onboarding_intent
        when 'learn' then exists (select 1 from public.learner_languages
                                   where user_id = v_user and status = 'active')
        when 'teach' then exists (select 1 from public.organizations o
                                   where o.personal_owner_id = v_user and o.deleted_at is null)
        when 'school' then exists (select 1 from public.organization_members m
                                     join public.organizations o on o.id = m.org_id
                                    where m.user_id = v_user and o.type <> 'personal'
                                      and private.is_active_member(m.org_id, v_user, '{institution_admin}'))
        else false end
      else false end;
    if not v_ready then
      raise exception 'step_not_ready' using errcode = '22023';
    end if;
  end if;
  update public.account_state set onboarding_step = p_step where user_id = v_user;
  return p_step;
end
$$;
revoke execute on function public.set_onboarding_step(text) from public, anon;
grant execute on function public.set_onboarding_step(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.learner_languages enable row level security;
alter table public.learner_level_events enable row level security;

grant select on public.learner_languages to authenticated;
grant update (goals, status) on public.learner_languages to authenticated;
grant select on public.learner_level_events to authenticated;

-- Owner reads and updates (goals, status); teachers read the languages of students they teach.
-- Rows are added only by add_learner_language, levels only through the level functions.
create policy learner_languages_select on public.learner_languages for select to authenticated
  using (user_id = (select auth.uid()) or (select private.can_teach_student(user_id)));
create policy learner_languages_update_self on public.learner_languages for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.is_eligible()));
create policy learner_level_events_select on public.learner_level_events for select to authenticated
  using (user_id = (select auth.uid()) or (select private.can_teach_student(user_id)));

create policy learner_languages_mfa on public.learner_languages as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy learner_level_events_mfa on public.learner_level_events as restrictive for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));

-- The primary language cannot be archived while it is the primary one.
create function private.guard_primary_language()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_primary and new.status = 'archived' then
    raise exception 'primary_language_archived' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger guard_primary_language before insert or update on public.learner_languages
  for each row execute function private.guard_primary_language();

-- ---------------------------------------------------------------------------
-- Fix from task 1.16: the personal organization's slug used only 16 hex digits of the user id,
-- which two users can share. It now uses the whole id (41 characters, within the 48 limit).
-- ---------------------------------------------------------------------------
create or replace function public.ensure_personal_organization()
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
  select 'personal-' || replace(v_user::text, '-', ''), p.display_name, 'personal',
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
