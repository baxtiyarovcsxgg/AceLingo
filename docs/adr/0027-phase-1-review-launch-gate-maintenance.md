# 0027. Phase 1 review: launch gate through the Data API, maintenance mode by environment variable

- Status: Accepted
- Date: 2026-12-15

## Context

Task 1.24 closes Phase 1 with a review, an accessibility audit and runbooks. The architecture
(T5) asks for a production deploy job that runs `select private.launch_gate()` with a
read-only database role, and (S1) for a maintenance mode in Vercel Edge Config that the
restore runbook and the purge reconciler switch.

## Decision

- **Launch gate reads `public.age_rules` through the Data API** with the publishable key
  (`scripts/launch-gate.mts`), instead of a database function called by a read-only role.
  The table is public by design, so the gate needs no database credentials, no new role and
  no new grant, and cannot change anything. It applies a stricter rule than the runtime
  check: no placeholder in any environment, not expired, reviewer and source present and
  not placeholders. CI runs it against the seeded placeholder row and requires a refusal
  (the T5 "staging database without a reviewed UZ row" test). The production workflow
  (`launch-gate.yml`) is skipped until the production project's URL is configured, and
  Vercel's Deployment Checks make it required for promotion (runbook production-launch.md).
- **Maintenance mode is `MAINTENANCE_MODE=on|off`**, a server environment variable read by the
  proxy, which rewrites every page request (including form posts and server actions) to a
  translated maintenance page before touching the session. Switching it needs a redeploy
  (about two minutes), which is acceptable for a manual restore. The Edge Config flag, which
  switches instantly and can be flipped by the reconciler, arrives with the automated purge
  before public launch.
- **Security review** (docs/reviews/phase-1.md): every `security definer` function has an
  empty `search_path`; `anon` can execute none of them and has `select` only on the public
  catalogs and age rules; `authenticated` has no table-level insert, update or delete (writes
  go through column grants under RLS or audited functions); RLS is on for every table in
  `public` and `private`; the only `using (true)` policies are on public catalogs. No
  finding needed a change.

## Consequences

- No database migration in this task.
- The maintenance page stops the app, not the Supabase API; the restore runbook states the
  residual window and keeps it short (purges are re-applied first).
- Items that need the owner (legal opinion, staging project, drills, email provider, Sentry
  DSN) are listed in the Phase 1 review as open sign-off items.
