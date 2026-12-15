# Runbook: restoring the database from a backup

Architecture S1 and R4, ADR 0025. A restore must never bring a deleted person back. Until the
automated purge with its external ledger ships (before public launch), purges are recorded
in the purge list in the team password manager (docs/runbooks/account-deletion.md, step 5).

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

## 3. Re-apply every purge newer than the restore point

For every line in the purge list dated after the restore point, in date order:

```sql
-- SQL Editor (runs as postgres). Returns the profile if the restore brought it back.
select id from public.profiles where id = '<user_id>';
```

If it is there, repeat steps 2 to 4 of docs/runbooks/account-deletion.md for that id
(`private.purge_account`, Storage folders, Authentication → Users). The restored row still
has its deletion request, so `purge_account` accepts it.

Also check accounts whose grace period ended between the restore point and now:

```sql
select * from private.due_account_deletions;
```

Purge any that are due, as in the normal runbook.

## 4. Reopen

1. Sign-ups back on (unless they were off before).
2. `MAINTENANCE_MODE=off` in Vercel, redeploy, check the home page and a sign-in.
3. Record the end time and the purged ids (ids only) in the incident log.

## Residual risk (accepted for Phase 1)

Maintenance mode stops the app, not the Supabase API itself. A person whose account was
purged after the restore point and who still holds a valid refresh token could reach their
own restored rows through the API between step 2 and step 3. Keep that window short: do
step 3 immediately. The automated purge (ledger plus reconciler, before public launch)
removes this gap.

## Drill

Before public launch, run this once on staging: purge a test user, restore a backup from
before the purge, follow steps 3 and 4, and confirm the user cannot sign in. Record the
result in the Phase 1 review.
