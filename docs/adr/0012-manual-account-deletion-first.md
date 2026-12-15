# 0012. Manual account deletion first, automated purge before public launch

- Status: Superseded by [0028](0028-automated-purge.md)
- Date: 2026-12-14
- Amends: [0011](0011-data-lifecycle.md)

## Context

Revision 6 of the architecture designs an automated purge: a write-once S3 ledger with daily
checkpoints, a `purge_runner` database role, a scheduler, and a Supabase Edge Function that
deletes files and logins. It is the most complex part of Phase 1 and is not needed while the
user base is small and invited.

## Decision

Until public launch, account deletion is a manual procedure run by a Platform Admin:

1. The user requests deletion in settings; the request and its 30-day due date are recorded and
   audited.
2. When a request is due, a Platform Admin runs a documented, audited purge procedure that
   removes the user's rows, Storage objects and Auth user, and records completion.
3. The admin keeps a list of completed purges outside the database, so they can be re-applied
   after any backup restore.

The automated system (S3 ledger, `purge_runner`, worker, Edge Function) is built and tested
before public launch, and public launch is blocked until it ships.

## Consequences

- Task 1.22 ships export, the deletion request, the grace period and the admin procedure; the
  AWS account is no longer needed for Phase 1.
- Deletion depends on an admin acting on time; the admin dashboard must list due requests.
