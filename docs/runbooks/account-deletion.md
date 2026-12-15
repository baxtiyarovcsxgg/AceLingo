# Runbook: purging a deleted account (manual, until public launch)

ADR 0012 and ADR 0025. A user's deletion request locks the account for 30 days. After that, a
platform admin removes it with the steps below. Check for due accounts at least once a week.

Every step runs in the Supabase dashboard of the project (staging or production). Never
run it from Vercel or from the app.

## 1. Find the due accounts

In **SQL Editor** (it runs as `postgres`):

```sql
select * from private.due_account_deletions;
```

Each row has the `user_id`, the request date and the due date. Before going on, check that
the due date has passed.

## 2. Remove the user's database rows

```sql
select private.purge_account('<user_id>');
```

The function:

- refuses if the grace period is still running or nothing was requested;
- refuses if the user signed a school attestation (`attestations_signed_by_user`). The school
  must hand the attestation over first. Write down the case and contact the school;
- pseudonymises the user's consent records and audit entries, deletes their level history,
  languages, personal organization (with its classrooms), profile, settings, memberships and
  requests, and records `account.purged` under the pseudonym it returns.

Copy the returned pseudonym into the purge list (step 5).

## 3. Delete the Storage folders

In **Storage**, open each bucket below and delete the folder named after the `user_id`, if it
exists:

- `exports`
- `avatars` (once avatars ship)

## 4. Delete the login

In **Authentication → Users**, search for the `user_id` and delete the user. The profile is
already gone, so nothing else cascades.

## 5. Record the purge outside the database

Add a line to the purge list kept in the team's password manager. The line holds the date,
the `user_id` and the pseudonym, and nothing else. After any restore from a backup, run steps
2 to 4 again for every id on the list that the restored database still holds.

## If something fails

- If `purge_account` raises an error, the transaction is rolled back and nothing is removed.
  Fix the cause and run it again.
- If step 3 or 4 fails after step 2, retry that step. The account can no longer sign in to
  anything useful, because its profile is gone.
