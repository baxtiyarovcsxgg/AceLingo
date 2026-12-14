# 0015. Email sign-up, sessions and the registration gate

- Status: Accepted, amended by 0017 (`complete_eligibility` takes the terms and records consent)
- Date: 2026-12-14

## Context

Task 1.12 adds email and password accounts. Architecture S4 and T5 require every way an account
comes into existence to pass one database check against reviewed age rules, with no global
default age and no age verification beyond a self-declared month and year of birth.

## Decision

- **Sessions.** `@supabase/ssr` keeps the session in cookies. `src/proxy.ts` refreshes it on
  every request (`getClaims()`), then redirects signed-out visitors away from app pages and
  signed-in users away from sign-in and sign-up. Server code reads the user through
  `src/lib/supabase/server.ts`, which awaits `io()` so session reads never enter a prerendered
  shell. The app layout checks again (`AccountGate`); RLS remains the final authority.
- **Confirmation links** carry a token hash to `/[locale]/auth/confirm`, which calls
  `verifyOtp`. Unlike PKCE links, they work in any browser. Expired, reused or forged links land
  on `/[locale]/link-expired`, which can send a new link. Hosted projects must use the same
  email template (`supabase/templates/confirmation.html`).
- **Registration gate.** The form sends country, birth month and terms acceptance as sign-up
  metadata. `private.before_user_created` (a Supabase Auth hook) refuses the sign-up before an
  auth user exists. The new-user trigger repeats the check with the same
  `private.registration_allowed` and stores the declaration once in `account_state`, so
  eligibility never depends on the hook being configured. Terms and privacy consent are recorded
  server-side in the same transaction. OAuth users stay `pending` until
  `complete_eligibility` (task 1.14).
- **Fail closed.** Countries without a valid `age_rules` row are closed at any age. Placeholder
  rows count only where `private.deployment` says `local` or `staging`; a database without that
  row is treated as production.
- **No account enumeration.** Sign-up and resend look the same whether or not the address has an
  account, and a failed sign-in never says whether the email or the password was wrong.
- Until a user is eligible, they cannot change settings or record consent.

## Consequences

Each hosted project needs, besides migrations: the auth hook enabled
(`pg-functions://postgres/private/before_user_created`), the confirmation template, "Confirm
email" on, minimum password length 10, the redirect allow-list, and on staging one
`private.deployment` row plus placeholder `age_rules`. Production opens sign-up in a country
only when its reviewed `age_rules` row is inserted.
