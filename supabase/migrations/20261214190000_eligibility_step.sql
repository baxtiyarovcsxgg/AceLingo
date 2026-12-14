-- Task 1.14: the eligibility step for accounts created without a declaration (Google sign-in).
-- The step now takes the terms acceptance too, and records terms and privacy consent in the
-- same transaction as the declaration, exactly as email sign-up does in private.handle_new_user.
-- Replaces public.complete_eligibility(text, date) from 20261214180000.

drop function public.complete_eligibility(text, date);

create function public.complete_eligibility(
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
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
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
revoke execute on function public.complete_eligibility(text, date, boolean) from public, anon;
grant execute on function public.complete_eligibility(text, date, boolean) to authenticated;

comment on function public.complete_eligibility(text, date, boolean) is
  'Eligibility step (T5): declares country and birth month once and accepts the terms. Returns ok, terms_not_accepted, invalid_declaration, country_not_reviewed or below_consent_age.';
