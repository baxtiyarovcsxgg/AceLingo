-- Local development and CI only. `supabase db reset` loads this after the migrations; it is
-- never applied to staging or production.

-- This database is a local one: placeholder age rules are accepted.
insert into private.deployment (environment) values ('local');

-- PLACEHOLDER age rules so sign-up can be exercised locally. These are not legal advice and
-- not reviewed values; production refuses placeholder rows (architecture S4/T5).
insert into public.age_rules
  (country_code, digital_consent_age, age_of_majority, guardian_consent_ok, school_attestation_ok,
   reviewed_by, reviewed_at, source_ref, next_review_due, is_placeholder)
values
  ('UZ', 16, 18, false, false, 'PLACEHOLDER - not reviewed', current_date,
   'placeholder for local development', current_date + 365, true);
