# Runbook: account deletion

ADR 0025 and ADR 0028. A user's deletion request locks the account for 30 days. After that,
the **Purge accounts** workflow (`.github/workflows/purge-accounts.yml`, daily at 02:17 UTC)
removes it:

1. It claims the account. From then on "Keep my account" is refused.
2. It writes the user id to the S3 ledger.
3. It deletes the database rows and the login in one transaction.
4. It deletes the files in Storage.

Nobody needs to act unless a run fails. A failed run sends an email from GitHub.

Until the ledger exists (repository variable `PURGE_LEDGER_BUCKET` unset), the workflow is
skipped. In that case use [the manual purge](#manual-purge-before-the-ledger-exists) at least
once a week.

## When a run fails

Open the failed run in GitHub → Actions → Purge accounts. Each problem is one line,
`Purge: <user_id>: <reason>`:

| Reason                                                  | What to do                                                                                                                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `attestations_signed_by_user`                           | The user signed a school attestation, and the school must keep who signed it. Ask the school to hand the attestation over to another admin. The next run purges the account.   |
| `purged before but back in the database (…)`            | A restore brought the person back, and the restored row has no due request. See [Re-applying a deletion after a restore](#re-applying-a-deletion-after-a-restore).             |
| `the ledger bucket has no Object Lock…` or an AWS error | Nothing was purged. Check the stack `infra/aws/purge-ledger.yaml` and the repository variables (production-launch.md). Never point the worker at a bucket without Object Lock. |
| Any other error                                         | The run tried every other account. Fix the cause and choose **Run workflow**. Every step can run twice safely.                                                                 |

A warning such as `no run recorded on <day>` means the schedule did not run that day. The
next run caught up. If warnings repeat, check that the workflow is enabled (Actions →
Purge accounts).

## Re-applying a deletion after a restore

The ledger shows that this person was purged before. In the Supabase dashboard, open
**SQL Editor** (it runs as `postgres`). Mark the deletion as due again:

```sql
update public.account_state
   set deletion_requested_at = now() - interval '31 days',
       deletion_scheduled_for = now() - interval '1 day'
 where user_id = '<user_id>';
```

Then run the workflow by hand. It purges the account and its files.

## Manual purge (before the ledger exists)

In **SQL Editor**:

```sql
select * from private.due_account_deletions;      -- check that each due date has passed
select private.purge_account('<user_id>');        -- rows and the login, in one transaction
```

`purge_account` refuses in these cases:

- the grace period is still running;
- nobody asked to delete the account;
- the user signed a school attestation (see the table above).

Next, open **Storage** and delete the folder named after the `user_id` in `exports` (and in
`avatars`, once avatars ship).

Finally, add a line to the purge list in the team's password manager: the date and the
`user_id`, nothing else. Once the ledger exists, copy every id on that list into it with the
AWS CLI, then run the workflow once:

```bash
aws s3api put-object --bucket "$PURGE_LEDGER_BUCKET" --key "entries/<user_id>.json" --if-none-match '*' --body /dev/null
```

After that, the password-manager list is no longer needed.
