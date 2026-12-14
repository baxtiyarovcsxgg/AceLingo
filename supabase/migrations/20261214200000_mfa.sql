-- Task 1.15: optional TOTP MFA (architecture: AAL2 read from auth.jwt() ->> 'aal').
-- Once a user has a verified factor, their own rows are reachable only from an AAL2 session.
-- The rule lives in RLS (restrictive policies), so a session that skipped the code challenge
-- gets nothing, whatever the app does.

-- True when the caller's session passed a second factor.
create function private.is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false);
$$;
grant execute on function private.is_aal2() to authenticated;

-- True when the caller may use their data at this assurance level: AAL2, or no verified
-- factor at all. Reads auth.mfa_factors, which only the definer can see.
create function private.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_aal2()
      or not exists (select 1 from auth.mfa_factors
                      where user_id = (select auth.uid()) and status = 'verified');
$$;
revoke execute on function private.mfa_satisfied() from public, anon;
grant execute on function private.mfa_satisfied() to authenticated;

-- Restrictive: combined with AND, on top of the existing permissive self policies.
create policy profiles_mfa on public.profiles as restrictive
  for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy account_state_mfa on public.account_state as restrictive
  for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy user_settings_mfa on public.user_settings as restrictive
  for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));
create policy consent_records_mfa on public.consent_records as restrictive
  for all to authenticated
  using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()));

-- Definer functions bypass RLS, so they check the same rule themselves.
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
  if v_user is null or not private.mfa_satisfied() then
    raise exception 'not signed in at the required level' using errcode = '42501';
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

create or replace function public.complete_eligibility(
  p_country text,
  p_birth_month date,
  p_terms_accepted boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_result text;
begin
  if v_user is null or not private.mfa_satisfied() then
    raise exception 'not signed in at the required level' using errcode = '42501';
  end if;
  -- Nothing is stored without the terms, so the user can still accept them and continue.
  if p_terms_accepted is not true then
    return 'terms_not_accepted';
  end if;
  v_result := private.apply_eligibility(v_user, p_country, p_birth_month);
  if v_result = 'ok' then
    insert into public.consent_records (user_id, purpose, policy_version, granted, created_at)
    select v_user, p.purpose, p.version, true, clock_timestamp()
      from private.policy_versions p
     where p.purpose in ('terms', 'privacy');
  end if;
  return v_result;
end
$$;
