# Phase 1 review

Date: 2026-12-15. Architecture revision 6, section 10. Tasks 1.1 to 1.24 except 1.20.

## What shipped

| Area                  | Tasks      | Where                                                                  |
| --------------------- | ---------- | ---------------------------------------------------------------------- |
| Scaffold, CI, env     | 1.1, 1.2   | ADR 0001, `.github/workflows/ci.yml`, `src/lib/env`                    |
| Design system, i18n   | 1.3–1.8    | 13 interface languages with Arabic RTL, shells, axe-checked primitives |
| Database foundation   | 1.9–1.11   | ADR 0013, 0014; private schema, default grants revoked                 |
| Authentication        | 1.12–1.15  | Email, password reset, Google, eligibility gate, optional TOTP MFA     |
| Organizations         | 1.16–1.18  | Memberships, invitations, classrooms, append-only audit log            |
| Onboarding, dashboard | 1.19, 1.21 | Learner languages, settings, real data only                            |
| Privacy               | 1.22       | Self-service export; deletion request, 30-day lock, manual purge       |
| Security, monitoring  | 1.23       | Nonce CSP, security headers, opt-in Sentry                             |
| Review                | 1.24       | This document, ADR 0027, runbooks, launch gate, maintenance mode       |

## Security review

Checked against the local database built from all migrations (queries in ADR 0027):

- Every `security definer` function sets `search_path = ''`. `anon` can execute none.
  The inventory test in `000_security_invariants` fails on any new definer function or grant.
- RLS is enabled on every table in `public` and `private`. Nothing in `private` is reachable
  by `anon`, `authenticated` or `service_role`.
- `anon` reads only catalogs and `age_rules`. `authenticated` has no table-level insert,
  update or delete: updates are column grants under RLS policies, every other write is an
  audited function.
- The only `using (true)` policies are the public catalog reads.
- The app holds no secret key (U2). The proxy is a convenience; layouts re-check and RLS
  decides. Payment status is not handled yet (Phase 5).
- CSP: no inline or eval script allowed in production; zero violations on every page in e2e.
- 14 pgTAP files (persona matrices per table), 254 unit tests, about 140 Playwright tests.

Findings: none that needed a change. Known, accepted limits are listed below.

## Accessibility audit

- axe (WCAG 2.0 to 2.2 A and AA) in light and dark mode on every public, auth and app page,
  in English and Arabic for key pages, plus the eligibility step, every onboarding step,
  the MFA challenge, password reset and the deletion screen.
- Keyboard: skip link is the first stop; mobile menu traps and restores focus; sign-in works
  with the keyboard only; focus rings are visible.
- Layout at 360, 768 and 1280 px in LTR and RTL, with screenshots in CI.
- Not yet done: a manual screen-reader pass (VoiceOver, TalkBack, NVDA). Recommended before
  beta with real users.

## Runbooks

- `docs/runbooks/account-deletion.md`: manual purge.
- `docs/runbooks/incident-response.md`: containment, the 24 and 72 hour notifications.
- `docs/runbooks/backup-restore.md`: maintenance mode, re-applying purges after a restore.
- `docs/runbooks/production-launch.md`: the launch gate and how to make it required.

## Open items before sign-off or launch

| Item                                                            | Needs                    | Blocks             |
| --------------------------------------------------------------- | ------------------------ | ------------------ |
| Task 1.20: domain, Resend SMTP, Turnstile                       | Owner's accounts and DNS | Real email, beta   |
| Sentry DSN in Vercel                                            | Owner's Sentry project   | Error alerts       |
| Uzbek legal opinion as an ADR; reviewed UZ age rule             | Lawyer                   | Production launch  |
| Staging project, Google OAuth client for staging                | Owner                    | Drills, beta       |
| Restore drill and S1 restore drill on staging                   | Staging                  | Public launch      |
| Automated purge: deploy the AWS stack, set variables (ADR 0028) | Owner's AWS account      | Public launch      |
| MFA reset support address                                       | Owner's email domain     | Beta               |
| Nightly tidy job: set the jobs' secret (ADR 0029)               | Production project       | Public launch      |
| Applying stored theme and locale at sign-in                     | Build                    | Nothing (polish)   |
| Manual screen-reader pass                                       | Tester                   | Beta (recommended) |
