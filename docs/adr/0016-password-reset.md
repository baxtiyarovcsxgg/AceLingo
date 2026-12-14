# 0016. Password reset

- Status: Accepted
- Date: 2026-12-14

## Context

Task 1.13 adds password reset. Reset must work once, must not reveal which emails have
accounts, and must not let an ordinary (possibly stolen) session set a password without the
old one.

## Decision

- **Request.** `/forgot-password` calls `resetPasswordForEmail`. The answer is the same for
  every address; only rate limiting is reported.
- **Link.** The recovery email carries a token hash to `/[locale]/auth/recovery`, which calls
  `verifyOtp({ type: "recovery" })` and opens `/reset-password`. A token hash works once, so a
  reused, expired or forged link lands on `/reset-link-expired`, which can send a new one.
- **Who may set a password.** The page (`RecoveryGate`) and the Server Action both require a
  session opened by an email link within the last hour, read from the access token's `amr`
  claim. Supabase Auth records a reset link as `otp`, the same as a sign-up confirmation link.
  Both prove control of the mailbox within the hour, which is all a reset proves, so both are
  accepted. A password or OAuth sign-in is refused.
- **After the change** the action signs out every session (`signOut({ scope: "global" })`),
  which revokes all refresh tokens, including this recovery session's. The user signs in again
  with the new password. Access tokens already issued stay valid until they expire (at most
  one hour); task 1.23 decides whether to shorten that.
- **Auth settings.** `secure_password_change` is on, so Supabase Auth itself refuses a password
  change from a session that is not recent, even when called directly with the publishable key.
- Changing a known password from settings is task 1.21. When MFA arrives (task 1.15), a reset
  for an account with MFA must also pass the second factor before the new password is saved.

## Consequences

- Reset links share Mailpit, the 1-second local send interval and the hosted email rate limit
  with confirmation links, until Resend and Turnstile arrive in task 1.20.
- The hosted projects need the recovery template and "Secure password change" set in the
  dashboard (README, "Hosted Supabase settings").
