# 0025. Account deletion: request with re-authentication, database lock, manual purge

- Status: Accepted, amended by [0028](0028-automated-purge.md)
- Date: 2026-12-15

## Context

Task 1.22 completes section 8 with account deletion. ADR 0012 ships deletion as a request, a
30-day grace period and a manual, audited purge by a platform admin. The automated workflow
(ledger, `acelingo_purger` role, worker, Edge Function) comes before public launch.

## Decision

- **Request.** Settings → Privacy asks for the password. An account without one (Google only)
  needs a sign-in within the last 10 minutes. Accounts with an authenticator are already at
  aal2. The password is checked by a throwaway client, so the user's own session is not
  touched. `request_account_deletion` refuses the only active admin of a school, language
  school or company. Otherwise it stores the request and the due date, 30 days ahead, in
  `account_state` and `data_requests`, and audits it. The app then signs out every session.
  Access tokens already issued stay valid until they expire.
- **Lock in the database.** While deletion is pending, `private.is_eligible()` is false, so RLS
  writes and every eligible-user RPC refuse the account. `assert_org_admin` and
  `assert_can_join` refuse it too (`deletion_pending`), and profile edits are blocked. The
  account can still read its rows, export its data and call `cancel_account_deletion`.
- **Locked screen.** The account gate shows only the deletion date, "Keep my account" and the
  data export.
- **Manual purge.** `private.purge_account(user)` can be executed only by `postgres`; no API
  role has the grant. It works only on due requests and refuses when the user signed a school
  attestation. It pseudonymises consent records and audit entries (R1), deletes level history,
  languages, the personal organization and the profile (which cascades), and audits the purge
  by pseudonym. The admin deletes Storage folders and the Auth user in the dashboard, as
  `docs/runbooks/account-deletion.md` describes, and keeps the purge list outside the database.
- **Deviation from the design: no purge role yet.** Postgres 16 makes the role's creator
  (`postgres`) an admin-only member of any role it creates. That breaks the CI invariant "no
  role is a member of acelingo_purger". Instead of changing that check, the manual purge runs
  as `postgres` and switches the append-only triggers off only inside its own transaction.
  The `ALTER TABLE` locks stop any other session from writing in that window. Postgres can
  already change triggers, as the design notes, so no new trust is added. The automated purge
  must resolve the role question before public launch.

## Consequences

- pgTAP `013_account_deletion` covers the sole-admin rule, request and cancel, the lock (RLS,
  RPCs, organization actions), the purge's refusals, what is removed and kept, other users'
  data, and that the guards are back on afterwards. Playwright covers the password check,
  sign-out of another device, the locked screen (with WCAG checks), and cancelling.
- Deletion depends on an admin acting on time. The admin dashboard (later phase) must list due
  requests; until then the runbook's weekly check applies.
