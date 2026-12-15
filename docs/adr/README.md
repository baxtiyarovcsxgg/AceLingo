# Architecture decision records

One file per decision. The approved source is the "AceLingo Phase 1 architecture" document,
revision 6 (13 December 2026). An ADR is never edited after acceptance except to change its
status; a new ADR supersedes it instead.

| ADR                                                       | Decision                                                                                                       | Status                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| [0001](0001-modular-monolith.md)                          | Modular monolith in one Next.js app                                                                            | Accepted                                       |
| [0002](0002-authorization.md)                             | Roles per membership, `authorize()` plus RLS, privileged writes via audited RPCs                               | Accepted                                       |
| [0003](0003-i18n.md)                                      | next-intl, locale in the URL, `dir` per locale                                                                 | Accepted                                       |
| [0004](0004-interface-vs-learning-language.md)            | Interface and learning language are independent                                                                | Accepted                                       |
| [0005](0005-payments.md)                                  | Payment provider adapter, built in Phase 5                                                                     | Accepted, provider choice open                 |
| [0006](0006-ai-providers.md)                              | AI provider adapter, built in Phase 3                                                                          | Accepted                                       |
| [0007](0007-content-versioning.md)                        | Immutable content versions plus a published pointer                                                            | Accepted                                       |
| [0008](0008-hosting-region.md)                            | Supabase and Vercel in Frankfurt                                                                               | Accepted, legal confirmation before production |
| [0009](0009-proficiency-model.md)                         | Framework-native proficiency levels, CEFR as comparison band                                                   | Accepted                                       |
| [0010](0010-independent-teachers.md)                      | A `personal` organization per independent teacher                                                              | Accepted                                       |
| [0011](0011-data-lifecycle.md)                            | Self-service export, 30-day soft delete, retention per data type                                               | Accepted, amended by 0012                      |
| [0012](0012-manual-account-deletion-first.md)             | Manual, audited account deletion until the automated purge ships before public launch                          | Superseded by 0028                             |
| [0013](0013-database-foundation.md)                       | Default grants revoked, private schema, shared timestamps trigger, CI security invariants                      | Accepted, amended by 0014                      |
| [0014](0014-public-catalogs.md)                           | Catalog tables are readable by signed-out visitors; framework-native level codes                               | Accepted                                       |
| [0015](0015-email-auth-and-registration-gate.md)          | Cookie sessions refreshed in the proxy, token-hash email links, one database gate for every sign-up            | Accepted, amended by 0017                      |
| [0016](0016-password-reset.md)                            | One-time reset link, email-proof session required, every session signed out after the change                   | Accepted                                       |
| [0017](0017-google-sign-in.md)                            | Google sign-in with PKCE; buttons only for configured providers; one atomic eligibility step                   | Accepted                                       |
| [0018](0018-totp-mfa.md)                                  | Optional TOTP MFA enforced in RLS; backup authenticator and manual admin reset as recovery                     | Accepted                                       |
| [0019](0019-organizations-and-memberships.md)             | Organizations and memberships checked in RLS by one helper; database invariants; append-only audit log         | Accepted                                       |
| [0020](0020-invitations-and-membership-rpcs.md)           | Membership changes only through audited RPCs; hashed single-use invitations; per-invitation school attestation | Accepted                                       |
| [0021](0021-classrooms-and-teacher-access.md)             | Classroom access through one helper that re-checks the organization role; NULL-safe permission checks          | Accepted                                       |
| [0022](0022-onboarding-and-learner-languages.md)          | Onboarding step stored and advanced in the database; learner languages with append-only level history          | Accepted, amended by 0023                      |
| [0023](0023-dashboard-and-settings.md)                    | Dashboard and settings show real data only; language status and primary changed through functions              | Accepted, amended by 0030                      |
| [0024](0024-self-service-data-export.md)                  | Data export under the user's own session into an owner-only bucket; a test catches unexported tables           | Accepted, amended by 0029                      |
| [0025](0025-account-deletion-request-and-manual-purge.md) | Deletion request with re-authentication, database lock during the grace period, manual purge by postgres       | Accepted, amended by 0028                      |
| [0026](0026-csp-nonce-security-headers-sentry.md)         | Nonce CSP on every page (pages render per request), security headers, opt-in Sentry without personal data      | Accepted                                       |
| [0027](0027-phase-1-review-launch-gate-maintenance.md)    | Launch gate reads age rules through the Data API; maintenance mode by environment variable until Edge Config   | Accepted                                       |
| [0028](0028-automated-purge.md)                           | Daily purge worker in GitHub Actions; claim, S3 Object Lock ledger, purge; every run replays the ledger        | Accepted                                       |
| [0029](0029-nightly-tidy-job.md)                          | Nightly tidy job: expired and orphaned export files, stale exports, audit IPs after 90 days                    | Accepted                                       |
| [0030](0030-preferences-at-sign-in.md)                    | Stored interface language and theme apply once, when a sign-in completes                                       | Accepted                                       |
