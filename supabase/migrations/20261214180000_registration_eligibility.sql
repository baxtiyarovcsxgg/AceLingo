-- Task 1.12: age rules and the registration gate (architecture S4, T5, U4).
-- Every way an account comes into existence calls private.registration_allowed. A missing,
-- placeholder (in production) or expired age_rules row closes registration in that country.

-- ---------------------------------------------------------------------------
-- age_rules: one reviewed row per country. Written only by platform admins (migration or
-- secret-key CLI); everyone may read it, because the sign-up page explains the rules.
-- ---------------------------------------------------------------------------
create table public.age_rules (
  country_code          char(2) primary key check (country_code ~ '^[A-Z]{2}$'),
  digital_consent_age   smallint not null check (digital_consent_age between 10 and 21),
  age_of_majority       smallint not null check (age_of_majority between 14 and 21),
  guardian_consent_ok   boolean not null default false,
  school_attestation_ok boolean not null default false,
  reviewed_by           text not null check (char_length(reviewed_by) between 1 and 200),
  reviewed_at           date not null,
  source_ref            text not null check (char_length(source_ref) between 1 and 500),
  next_review_due       date not null,
  is_placeholder        boolean not null default false,  -- accepted in local and staging only
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (next_review_due > reviewed_at)
);
create trigger set_updated_at before update on public.age_rules
  for each row execute function private.set_updated_at();
alter table public.age_rules enable row level security;
create policy age_rules_read on public.age_rules for select to anon, authenticated using (true);
grant select on public.age_rules to anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.deployment: which environment this database is. One row, written by hand on local
-- (supabase/seed.sql) and staging. No row means production, so a forgotten row fails closed.
-- ---------------------------------------------------------------------------
create table private.deployment (
  singleton   boolean primary key default true check (singleton),
  environment text not null check (environment in ('local', 'staging', 'production')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger set_updated_at before update on private.deployment
  for each row execute function private.set_updated_at();
alter table private.deployment enable row level security;

create function private.deployment_environment()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select environment from private.deployment), 'production');
$$;

-- ---------------------------------------------------------------------------
-- Declared age and eligibility live in self-only account_state (R2, U4).
-- birth_month is the first day of the month; the full date of birth is never collected.
-- ---------------------------------------------------------------------------
alter table public.account_state
  add column residence_country     char(2) check (residence_country ~ '^[A-Z]{2}$'),
  add column birth_month           date check (birth_month = date_trunc('month', birth_month)::date),
  add column age_basis             text not null default 'self_declared'
                                     check (age_basis in ('self_declared', 'school_attested')),
  add column age_declared_at       timestamptz,
  add column eligibility           text not null default 'pending'
                                     check (eligibility in ('pending', 'eligible', 'rejected')),
  add column eligibility_reason    text,
  add column eligibility_checked_at timestamptz,
  add constraint account_state_eligibility_needs_declaration
    check (eligibility = 'pending'
           or (residence_country is not null and birth_month is not null
               and age_declared_at is not null and eligibility_checked_at is not null));

-- ---------------------------------------------------------------------------
-- The gate.
-- ---------------------------------------------------------------------------
create function private.valid_age_rule(p_country char(2))
returns public.age_rules
language sql
stable
set search_path = ''
as $$
  select r.*
    from public.age_rules r
   where r.country_code = p_country
     and r.next_review_due >= current_date
     and (not r.is_placeholder or private.deployment_environment() <> 'production');
$$;

-- Returns 'ok' or a refusal code the app translates:
--   invalid_declaration  country or month malformed, or a birth month in the future
--   country_not_reviewed no valid age_rules row (S4: closed for everyone, at any age)
--   below_consent_age    the declared age is under the country's digital consent age
-- The school_invite path (U4) is added with invitations in task 1.17; until then it is
-- treated like self sign-up.
create function private.registration_allowed(
  p_country text, p_birth_month date, p_path text default 'self')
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

  -- Only the month is known, so count the birthday as the last day of that month: someone
  -- is never treated as older than they might be.
  v_age := extract(year from age(current_date, (p_birth_month + interval '1 month - 1 day')::date));
  if v_age >= v_rule.digital_consent_age then
    return 'ok';
  end if;
  return 'below_consent_age';
end
$$;

-- Records a declaration once and decides eligibility. Called only by definer functions.
create function private.apply_eligibility(p_user uuid, p_country text, p_birth_month date)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_result text := private.registration_allowed(p_country, p_birth_month, 'self');
begin
  if v_result = 'invalid_declaration' then
    return v_result;  -- nothing is stored; the user can correct the form
  end if;
  update public.account_state
     set residence_country      = p_country,
         birth_month            = p_birth_month,
         age_basis              = 'self_declared',
         age_declared_at        = now(),
         eligibility            = case when v_result = 'ok' then 'eligible' else 'rejected' end,
         eligibility_reason     = v_result,
         eligibility_checked_at = now()
   where user_id = p_user and eligibility = 'pending';
  if not found then
    raise exception 'eligibility already decided' using errcode = '42501';
  end if;
  return v_result;
end
$$;

-- True when the caller has passed the gate. Used by RLS policies and functions.
create function private.is_eligible()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.account_state
                  where user_id = (select auth.uid()) and eligibility = 'eligible');
$$;
grant execute on function private.is_eligible() to authenticated;

-- The eligibility step for accounts created without a declaration (Google sign-in, task 1.14).
-- Country and birth month can be set only here, and only once.
create function public.complete_eligibility(p_country text, p_birth_month date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  return private.apply_eligibility(v_user, p_country, p_birth_month);
end
$$;
revoke execute on function public.complete_eligibility(text, date) from public, anon;
grant execute on function public.complete_eligibility(text, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Supabase Auth "before user created" hook: refuses an email sign-up before the auth user
-- exists. The new-user trigger below repeats the check authoritatively.
-- Hosted projects enable it in Authentication > Hooks (see README).
-- ---------------------------------------------------------------------------
create function private.before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(event -> 'user' -> 'user_metadata', '{}'::jsonb);
  v_provider text := coalesce(event -> 'user' -> 'app_metadata' ->> 'provider', 'email');
  v_month date;
  v_result text;
begin
  if v_provider <> 'email' then
    return '{}'::jsonb;  -- OAuth users declare on the eligibility step
  end if;
  if coalesce((v_meta ->> 'terms_accepted')::boolean, false) is not true then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400, 'message', 'registration_refused:terms_not_accepted'));
  end if;
  begin
    v_month := to_date(v_meta ->> 'birth_month', 'YYYY-MM');
  exception when others then
    v_month := null;
  end;
  v_result := private.registration_allowed(v_meta ->> 'residence_country', v_month, 'self');
  if v_result <> 'ok' then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'registration_refused:' || v_result));
  end if;
  return '{}'::jsonb;
end
$$;
revoke execute on function private.before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- New-user trigger: now also records the sign-up declaration and terms consent.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text := btrim(coalesce(v_meta ->> 'display_name', v_meta ->> 'full_name',
                                v_meta ->> 'name', ''));
  v_locale text := v_meta ->> 'ui_locale';
  v_month date;
  v_result text;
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

  -- Email sign-up carries the declaration; OAuth users stay pending until the eligibility step.
  if v_meta ? 'residence_country' and v_meta ? 'birth_month' then
    begin
      v_month := to_date(v_meta ->> 'birth_month', 'YYYY-MM');
    exception when others then
      v_month := null;
    end;
    v_result := private.apply_eligibility(new.id, v_meta ->> 'residence_country', v_month);
    if v_result = 'ok' and coalesce((v_meta ->> 'terms_accepted')::boolean, false) then
      insert into public.consent_records (user_id, purpose, policy_version, granted, created_at)
      select new.id, p.purpose, p.version, true, clock_timestamp()
        from private.policy_versions p
       where p.purpose in ('terms', 'privacy');
    end if;
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Until a user is eligible they cannot write settings or record consent (T5).
-- ---------------------------------------------------------------------------
drop policy user_settings_insert_self on public.user_settings;
drop policy user_settings_update_self on public.user_settings;
create policy user_settings_insert_self on public.user_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_eligible()));
create policy user_settings_update_self on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.is_eligible()));

create or replace function public.record_consent(p_purpose text, p_granted boolean)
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
  if not exists (select 1 from public.account_state
                  where user_id = v_user and eligibility = 'eligible') then
    raise exception 'account not eligible' using errcode = '42501';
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
