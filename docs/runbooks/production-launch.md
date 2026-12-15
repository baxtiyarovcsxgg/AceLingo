# Runbook: production launch gate

Architecture T5 and ADR 0027. Production must not open before every launch country has a
reviewed, current age rule.

## Three independent checks

1. **Deploy gate.** `.github/workflows/launch-gate.yml` runs `scripts/launch-gate.mts` on every
   push to `main`. It reads `public.age_rules` from production through the Data API and fails
   unless each country in `LAUNCH_COUNTRIES` (default `UZ`) has a row that is not a
   placeholder, not expired, and has a reviewer and a source.
2. **Runtime.** The database itself refuses registration in a country without a valid row
   (`private.valid_age_rule`), so even a bypassed gate cannot register anyone.
3. **Sign-off.** Phase 1 sign-off needs the signed legal opinion recorded as an ADR, and the
   UZ row's `source_ref` points to that ADR.

## Setting it up when the production project exists

1. GitHub → Settings → Environments: create `production`. Add repository variables
   `PRODUCTION_SUPABASE_URL` and `PRODUCTION_SUPABASE_PUBLISHABLE_KEY` (public values) and,
   if needed, `LAUNCH_COUNTRIES`. Until the URL variable exists, the job is skipped.
2. Vercel → Project → Settings → Deployment Checks: add the GitHub check
   "Launch gate (reviewed age rules)" so a production deployment is not promoted unless the
   check passes.
3. Insert the reviewed UZ row in production (SQL Editor, as postgres), with `reviewed_by`
   naming the lawyer, `source_ref` naming the ADR, and `next_review_due` within a year.
4. Run the workflow by hand (Actions → Launch gate → Run workflow) and check it passes.

CI proves the gate refuses the placeholder row from `supabase/seed.sql` on every pull request.

## Automated purge (ADR 0028), required before public launch

1. In the AWS account, region eu-central-1, CloudFormation → Create stack with
   `infra/aws/purge-ledger.yaml`. Keep `GitHubRepository` and `GitHubEnvironment`
   (`production`). Set `CreateGitHubOidcProvider` to `false` if the account already trusts
   GitHub. Note the outputs `LedgerBucketName` and `PurgeWorkerRoleArn`.
2. In GitHub → Settings → Environments → `production`:
   - under deployment branches, allow `main` only;
   - add the secret `JOBS_SUPABASE_SECRET_KEY`, a secret key of the production project
     made for the scheduled jobs only (Supabase → Project Settings → API Keys → new secret
     key). The purge worker and the nightly tidy job use it.
3. Add the repository variables `PURGE_LEDGER_BUCKET` and `PURGE_LEDGER_ROLE_ARN` (the stack
   outputs). `PURGE_LEDGER_REGION` and `PURGE_LEDGER_MIN_RETENTION_DAYS` are optional
   (defaults: eu-central-1 and 365).
4. Copy the ids from the manual purge list into the ledger (account-deletion.md, end).
5. Actions → Purge accounts → Run workflow. Check that it passes and that the bucket has a
   new object under `checkpoints/`.
6. Run the restore drill on staging (backup-restore.md) and record it in the Phase 1 review.

## Nightly tidy job (ADR 0029), required before public launch

It needs only `PRODUCTION_SUPABASE_URL` and the secret `JOBS_SUPABASE_SECRET_KEY` from the
section above. Once both exist, run Actions → Nightly tidy → Run workflow once and check
that it passes. A failed run sends an email from GitHub. Nothing is lost if it fails: the
next night removes the files.
