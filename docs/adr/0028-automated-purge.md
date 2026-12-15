# 0028. Automated purge: daily worker in GitHub Actions, S3 Object Lock ledger, no purger role

- Status: Accepted
- Date: 2026-12-15
- Supersedes: [0012](0012-manual-account-deletion-first.md); amends [0025](0025-account-deletion-request-and-manual-purge.md)

## Context

ADR 0012 shipped account deletion as a manual procedure and blocked public launch until the
automated purge of architecture revision 6 exists: a write-once S3 ledger with daily
checkpoints, a dedicated database role, a scheduler, and a worker that deletes files and
logins. A database restore must never bring a deleted person back for good (S1, R4). ADR 0025
left the role question open: Postgres 16 and later make the role's creator an admin member
of every role it creates, which breaks the invariant "no role is a member of
acelingo_purger".

## Decision

- **Worker.** `scripts/purge-accounts.mts`, a Node script in this repository, run by
  `.github/workflows/purge-accounts.yml` every day at 02:17 UTC and by hand after a restore.
  The design placed it in a Supabase Edge Function. A GitHub workflow was chosen instead
  because:
  - it gets AWS access through GitHub OIDC, with a one-hour session and no stored AWS keys;
  - it runs on the same Node toolchain as the rest of the repository, so CI tests the real
    script against the local stack;
  - its secrets sit in the `production` environment, which runs only code from `main`.
    The app itself still holds no secret key (U2).
- **Order per account: claim, ledger, purge, files.**
  1. `purge_claim_account` marks the account in `private.purge_claims`. From then on
     `cancel_account_deletion` refuses with `purge_in_progress`, so nobody can keep an
     account whose id is already in the ledger.
  2. The worker writes `entries/<user id>.json` to the ledger (`If-None-Match: *`).
  3. `purge_claimed_account` runs `private.purge_account`, which now also deletes the Auth
     user, PKCE flow state and Auth's audit entries for that user, in the same transaction
     as the rows. A stopped run therefore never leaves a login without a profile. Storage
     objects cannot be deleted in SQL. The worker deletes them through the Storage API and
     finds them with `purge_ledger_status`.

  If the ledger write fails, nothing is purged. If a step after it fails, the next run
  replays the entry.

- **Replay on every run is the reconciler.** Each run first reads the whole ledger. A person
  who is back in the database (after a restore, or a stopped run) is claimed and purged
  again, and files left in their folders are removed. A restore therefore heals itself at
  the next run; the restore runbook starts one by hand at once. A restored account that no
  longer has a due request (restore point before the request) is not purged automatically,
  because no API role can purge an account nobody asked to delete. The run fails and names
  it, and a platform admin re-applies the request (runbook).
- **Ledger.** An S3 bucket in eu-central-1 with Object Lock in compliance mode
  (`infra/aws/purge-ledger.yaml`):
  - Default retention is 365 days. While it runs, nobody can change or delete an entry,
    including the AWS root user. A lifecycle rule expires an entry after its retention.
  - The bucket policy refuses a write without `If-None-Match`. The workflow's role can put,
    get and list, and nothing else. The trust policy accepts only this repository's
    `production` environment.
  - Before a run, the worker checks that the bucket has Object Lock in compliance mode with
    at least `PURGE_LEDGER_MIN_RETENTION_DAYS` of retention.
  - An entry holds the user id and a time. It never holds the pseudonym, so nothing outside
    the database links the two.
- **Checkpoints.** Each run writes `checkpoints/<day>/<time>.json` with counts only. The next
  run warns about any of the last seven days without one.
- **No purger role.** The worker functions are `security definer`, owned by `postgres`, with
  `search_path = ''`, and executable only by `service_role`. Only the worker holds that key.
  No new role exists, so invariant 11 stays as it is. The functions add no power to the
  secret key: `private.purge_account` still refuses accounts without a request, accounts in
  the grace period and attestation signers. Its unchecked form stays executable by
  `postgres` only.
- **Failures are loud.** The run exits non-zero when any account needs a person. That covers
  an attestation signer, a ledger entry back without a request, and any error. The log
  names the user id and the reason. GitHub emails failed scheduled runs.

## Consequences

- Public launch needs the owner to deploy the CloudFormation stack and set the variables and
  secret listed in `docs/runbooks/production-launch.md`. Until `PURGE_LEDGER_BUCKET` is set,
  the workflow is skipped and the manual runbook still applies.
- The weekly manual check of ADR 0025 becomes a reaction to a failed run.
- pgTAP `014_automated_purge` covers grants, claims, the cancel refusal, the purge of the
  login and the ledger status. Unit tests cover the worker's order and failure handling.
  `pnpm test:integration` runs the real script in CI against the local stack, with
  Supabase's S3 endpoint as the ledger. The Object Lock check is skipped only when
  `PURGE_LEDGER_ENDPOINT` is set.
- GitHub cron can start late, and a missed day is caught up by the next run. Schedules in a
  public repository stop after 60 days without activity. The missed-day warning and the
  restore drill make that visible.
- The Edge Config maintenance flag of ADR 0027 is not part of this decision. Maintenance
  mode stays an environment variable, and the window it covered is now closed by replaying
  the ledger at once.
