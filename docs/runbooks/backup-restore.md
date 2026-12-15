# Runbook: restoring the database from a backup

Architecture S1 and R4, ADR 0028. A restore must never bring a deleted person back. Every
purged user id is in the S3 ledger, which no database restore can roll back. The
**Purge accounts** workflow replays the ledger on every run and purges again anyone the
restore brought back.

Backups are managed by Supabase (dashboard → Database → Backups). Only the incident lead
starts a restore, and writes every step into an incident log (incident-response.md, step 1).

## 1. Before the restore

1. **Maintenance mode on.** In Vercel → Settings → Environment Variables, set
   `MAINTENANCE_MODE=on` for Production (or Preview, for staging) and redeploy. Check that
   any page shows "Down for maintenance". Every page, form and server action now stops at
   that page.
2. **Sign-ups off.** Supabase dashboard → Authentication → Sign In / Providers: turn off
   "Allow new users to sign up".
3. Write down the restore point (date and time) and the reason.

## 2. Restore

Start the restore in Supabase (Database → Backups). Wait until the project is healthy again.

## 3. Purge everyone the restore brought back

At once, in GitHub → Actions → **Purge accounts** → **Run workflow** (branch `main`). The run:

- purges again every person in the ledger whom the restored database still holds, with
  their login and files;
- purges every account whose grace period has ended, including any that came due between
  the restore point and now.

If the run fails with `purged before but back in the database (no_deletion_requested)`,
the restore point is older than that person's request. Follow "Re-applying a deletion after
a restore" in docs/runbooks/account-deletion.md, then run the workflow again. Repeat until a
run passes.

**Before the ledger exists** (variable `PURGE_LEDGER_BUCKET` unset), the workflow is skipped.
Instead, check every id in the purge list in the password manager that is dated after the
restore point:

```sql
-- SQL Editor (runs as postgres). Returns the profile if the restore brought it back.
select id from public.profiles where id = '<user_id>';
```

If the profile is there, repeat the manual purge from account-deletion.md for that id.

## 4. Reopen

1. Sign-ups back on (unless they were off before).
2. `MAINTENANCE_MODE=off` in Vercel, redeploy, check the home page and a sign-in.
3. Record the end time and the run's link (not the user ids) in the incident log.

## Residual risk

Maintenance mode stops the app, not the Supabase API itself. Between step 2 and the end of
step 3, a purged person who still holds a valid refresh token could reach their own
restored rows through the API. Keep that window to minutes: start step 3 as soon as the
project is healthy. The run takes well under a minute for hundreds of ledger entries.

## Drill

Before public launch, run this once on staging:

1. Purge a test user through the workflow.
2. Restore a backup from before the purge.
3. Follow steps 3 and 4.
4. Confirm the user cannot sign in, that the run reported `1 purged again from the ledger`,
   and that no new ledger entry was written for that user.

Record the result in the Phase 1 review.
