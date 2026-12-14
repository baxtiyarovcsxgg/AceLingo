# 0018. Optional TOTP MFA and its recovery path

- Status: Accepted
- Date: 2026-12-14

## Context

Task 1.15 adds optional two-step verification. The architecture reads the assurance level from
the access token (`auth.jwt() ->> 'aal'`) and will require AAL2 for platform admins (in RLS)
and for institution-admin role changes (tasks 1.16–1.17). The plan asks for enrolment, a
challenge, a recovery path, AAL2 visible in the session, and unit tests on the AAL guard.

## Decision

- **Factor.** TOTP authenticator apps only (Supabase Auth `mfa.totp`). Phone and WebAuthn stay
  off.
- **Enforced in the database.** `private.mfa_satisfied()` is true at AAL2, or when the user
  has no verified factor. It is a definer function, because it reads `auth.mfa_factors`.
  Restrictive policies on every table holding user data (profiles, account_state,
  user_settings, consent_records) require it. The definer functions `record_consent` and
  `complete_eligibility` check it too. A pgTAP invariant fails when a new table with a user
  column lacks the policy. So a session that skipped the code reads nothing, whatever the app
  does.
- **AAL guard in the app.** `needsChallenge` is true when the session is `aal1` and the user
  has a verified authenticator. The factor list comes from `getUser()` (Auth), not from the
  cookie. `AccountGate` sends such sessions to `/mfa` before reading any rows. Password
  sign-in goes there directly. A reset link for an MFA account goes to `/mfa?next=reset`, and
  the reset action refuses without AAL2. `/mfa` continues only to an allow-listed target
  (`reset`, `security`) or the dashboard.
- **Enrolment** lives on `/security`. It shows a QR code, the secret for manual entry, and asks
  for a first code; nothing changes until that code is accepted. Unfinished setups are removed
  before a new one starts. Removing a verified factor needs AAL2 (enforced by Auth). Auth ties
  AAL2 to the factor that unlocked the session, so removing that factor drops the session to
  AAL1. The app then asks for a code from the remaining authenticator.
- **Recovery path.** Supabase recovery codes exist but are experimental on both the client and
  the server, so Phase 1 does not depend on them. Recovery is:
  1. A **backup authenticator**: a second TOTP factor on another device. The page suggests one
     as soon as the first is on. The limit is two.
  2. **Manual reset by an admin**, as for account deletion (ADR 0012). The user writes from the
     account's email address. The admin verifies identity, removes the factors through the
     Auth admin API with the secret key (never from the app), and records an audit note. The
     runbook and support address are part of task 1.24. Self-service recovery codes are
     reconsidered once Supabase marks them stable.

## Consequences

- Every new table with user data needs the restrictive MFA policy; the invariant enforces it.
- Platform-admin and institution-admin rules in tasks 1.16–1.17 build on `private.is_aal2()`.
- Hosted projects need TOTP enabled in Authentication > Multi-Factor (README).
- The QR code is a `data:` image. The CSP in task 1.23 must allow `img-src data:`.
