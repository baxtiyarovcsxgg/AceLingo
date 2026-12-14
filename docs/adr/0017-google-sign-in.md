# 0017. Google sign-in and the eligibility step

- Status: Accepted
- Date: 2026-12-14

## Context

Task 1.14 adds Google sign-in. Architecture T5 requires every account to pass one database
check against reviewed age rules. Google tells us nothing about country or age, so an account
created by Google must declare before it can use the app, and that declaration must be as
binding as the one made at email sign-up (ADR 0015).

## Decision

- **Flow.** "Continue with Google" posts to a Server Action that calls `signInWithOAuth` and
  redirects to the URL Supabase Auth returns. The PKCE verifier stays in a cookie on this
  device. Google returns through Supabase Auth to `/[locale]/auth/callback`, which exchanges
  the one-time code for a session. A missing, cancelled, reused or foreign code lands on
  `/sign-in-failed`. The same button signs up a new user and signs in an existing one.
- **Buttons only where configured.** `NEXT_PUBLIC_AUTH_PROVIDERS` lists the providers enabled
  in the deployment's Supabase project. Without `google` there, no button renders and the
  action refuses, so there is never a dead button.
- **Eligibility step.** The hook lets OAuth sign-ups through and the new-user trigger leaves
  them `pending`. `AccountGate` shows a pending account the same declaration as email sign-up
  (country, month and year of birth, terms) instead of the app. `public.complete_eligibility`
  now takes the terms too. In one transaction it refuses without them (storing nothing),
  applies the declaration once, and records terms and privacy consent when the result is `ok`.
  A refused declaration rejects the account, as at email sign-up. The form warns that the
  answer can't be changed later.
- **Interface language.** Google carries none, so the step saves the locale it was shown in.
- **Tests.** Google can't be reached from CI. The e2e test stops the browser at Supabase
  Auth's `/authorize` and checks provider, return URL and PKCE challenge. Test fixtures create
  "Google-shaped" pending accounts through the Auth admin API with the local stack's secret key
  (`E2E_SUPABASE_SECRET_KEY`, never read by the app). The acceptance check in the plan, a
  real sign-in with a Google test account, runs on staging.

## Consequences

- A person from a country without reviewed rules who signs in with Google gets an account that
  is immediately rejected, where email sign-up refuses before creating one. Manual deletion
  (ADR 0012) covers such accounts until the automated purge.
- Hosted projects need the Google provider and the Vercel variable set (README).
- Account linking follows Supabase defaults: a Google identity with the same verified email as
  an existing account joins that account.
