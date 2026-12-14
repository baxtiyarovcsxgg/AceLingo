-- Task 1.11: profiles, account_state, user_settings, consent_records, the new-user trigger, RLS.
-- Design: architecture section 6, R1 (consent is append-only), R2 (profiles hold only shareable
-- columns; private fields live in self-only account_state), S2 (append-only guard).
-- Age, residence and eligibility columns arrive with registration_allowed (task 1.12).

-- ---------------------------------------------------------------------------
-- profiles: only what other people may eventually see (R2). Created by trigger only.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text not null check (display_name = btrim(display_name)
                                    and char_length(display_name) between 1 and 80),
  avatar_path  text check (avatar_path is null or (avatar_path like id::text || '/%'
                                                   and char_length(avatar_path) <= 200)),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- account_state: private, self-only account fields (R2). Written by definer functions only.
-- ---------------------------------------------------------------------------
create table public.account_state (
  user_id                uuid primary key references public.profiles on delete cascade,
  onboarding_step        text not null default 'locale'
                           check (onboarding_step in ('locale', 'intent', 'profile', 'role_setup',
                                                      'completed')),
  deletion_requested_at  timestamptz,
  deletion_scheduled_for timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check ((deletion_requested_at is null) = (deletion_scheduled_for is null)),
  check (deletion_scheduled_for is null or deletion_scheduled_for > deletion_requested_at)
);

-- ---------------------------------------------------------------------------
-- user_settings: preferences the user edits directly.
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id                    uuid primary key references public.profiles on delete cascade,
  ui_locale                  text not null default 'en'
                               references public.ui_locales on delete restrict,
  theme                      text not null default 'system'
                               check (theme in ('system', 'light', 'dark')),
  timezone                   text not null default 'UTC' check (char_length(timezone) <= 64),
  daily_goal_minutes         smallint not null default 15
                               check (daily_goal_minutes between 5 and 240),
  -- S5: whether teachers in other organizations may see this learner's assessments. Not
  -- user-editable until the minors rule lands with learner_languages (task 1.19).
  share_external_assessments boolean not null default false,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index user_settings_ui_locale_idx on public.user_settings (ui_locale);

create function private.validate_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end
$$;
revoke execute on function private.validate_timezone() from public;

create trigger validate_timezone before insert or update of timezone on public.user_settings
  for each row execute function private.validate_timezone();

-- ---------------------------------------------------------------------------
-- consent_records: append-only history (R1). No foreign key: on purge, user_id is replaced
-- by a pseudonym so the record of what was consented to survives without the person.
-- ---------------------------------------------------------------------------
create table private.policy_versions (
  purpose      text primary key check (purpose in ('terms', 'privacy', 'marketing')),
  version      text not null check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$'),
  published_at timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger set_updated_at before update on private.policy_versions
  for each row execute function private.set_updated_at();

-- Draft versions until the legal texts are approved (task 1.24 sign-off).
insert into private.policy_versions (purpose, version) values
  ('terms', '2026-12-14-draft'),
  ('privacy', '2026-12-14-draft'),
  ('marketing', '2026-12-14-draft');

create table public.consent_records (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid,
  subject_pseudonym uuid,
  purpose           text not null check (purpose in ('terms', 'privacy', 'marketing')),
  policy_version    text not null,
  granted           boolean not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((user_id is null) <> (subject_pseudonym is null))
);
create index consent_records_user_purpose_idx
  on public.consent_records (user_id, purpose, created_at desc);

-- S2: only the purge function (owned by acelingo_purger, task 1.22) may change these rows.
create function private.guard_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'acelingo_purger' then
    return coalesce(new, old);
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end
$$;
revoke execute on function private.guard_append_only() from public;

create trigger append_only before update or delete on public.consent_records
  for each row execute function private.guard_append_only();

-- The current state is the latest row per purpose; callers see only their own rows (RLS).
create view public.current_consents with (security_invoker = true) as
select distinct on (user_id, purpose) user_id, purpose, policy_version, granted, created_at
  from public.consent_records
 where user_id is not null
 order by user_id, purpose, created_at desc, id;

-- The only way to record consent: user, time and policy version come from the server.
create function public.record_consent(p_purpose text, p_granted boolean)
returns public.consent_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_version text;
  v_row public.consent_records;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select version into v_version from private.policy_versions where purpose = p_purpose;
  if v_version is null then
    raise exception 'unknown consent purpose: %', p_purpose using errcode = '22023';
  end if;
  -- clock_timestamp, not now(): two changes in one transaction must still be ordered.
  insert into public.consent_records (user_id, purpose, policy_version, granted, created_at)
  values (v_user, p_purpose, v_version, p_granted, clock_timestamp())
  returning * into v_row;
  return v_row;
end
$$;
revoke execute on function public.record_consent(text, boolean) from public, anon;
grant execute on function public.record_consent(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- New users: one profile, account_state and user_settings row per auth user.
-- Display name: the name the user typed or Google supplied, else a neutral default that
-- onboarding asks them to change. The email is never used, so it cannot leak to classmates.
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name',
                                new.raw_user_meta_data ->> 'full_name',
                                new.raw_user_meta_data ->> 'name', ''));
  v_locale text := new.raw_user_meta_data ->> 'ui_locale';
begin
  if v_name = '' then
    v_name := 'Learner';
  end if;
  if v_locale is null
     or not exists (select 1 from public.ui_locales where code = v_locale and is_enabled) then
    v_locale := 'en';
  end if;

  insert into public.profiles (id, display_name) values (new.id, left(v_name, 80));
  insert into public.account_state (user_id) values (new.id);
  insert into public.user_settings (user_id, ui_locale) values (new.id, v_locale);
  return new;
end
$$;
revoke execute on function private.handle_new_user() from public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Timestamps, RLS, grants.
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.account_state
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.user_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.consent_records
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;
alter table public.account_state enable row level security;
alter table public.user_settings enable row level security;
alter table public.consent_records enable row level security;
alter table private.policy_versions enable row level security;

-- profiles: read self (other people are added by can_see_profile in task 1.16); update only
-- the two shareable columns. Rows are created and deleted only with the auth user.
create policy profiles_select_self on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path) on public.profiles to authenticated;

-- account_state: read self only; written by definer functions in later tasks.
create policy account_state_select_self on public.account_state
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.account_state to authenticated;

-- user_settings: read, create and edit self.
create policy user_settings_select_self on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_settings_insert_self on public.user_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_settings_update_self on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.user_settings to authenticated;
grant insert (user_id, ui_locale, theme, timezone, daily_goal_minutes) on public.user_settings
  to authenticated;
grant update (ui_locale, theme, timezone, daily_goal_minutes) on public.user_settings
  to authenticated;

-- consent_records: read self; written only through record_consent.
create policy consent_records_select_self on public.consent_records
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.consent_records to authenticated;
grant select on public.current_consents to authenticated;
