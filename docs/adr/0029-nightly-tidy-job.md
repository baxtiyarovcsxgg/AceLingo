# 0029. Nightly tidy job: export files, stale exports, audit IP addresses

- Status: Accepted
- Date: 2026-12-15
- Amends: [0024](0024-self-service-data-export.md)

## Context

ADR 0024 keeps an export's file for 7 days, but after that nothing removes the file. The
file stays in Storage until the user starts a new export. A file uploaded for an export that
never completed is also never removed. A pending export older than 15 minutes is treated as
failed only when the same user asks again. ADR 0011 requires that IP addresses in the audit
log be removed after 90 days.

## Decision

- **One script, one schedule.** `scripts/tidy.mts` runs from
  `.github/workflows/nightly-tidy.yml` every day at 03:43 UTC, after the purge. It uses the
  same environment and the same secret key as the purge worker (ADR 0028). The secret is
  named `JOBS_SUPABASE_SECRET_KEY`, so both jobs use one dedicated key that can be rotated
  in one place.
- **Files first, records second.**
  - `tidy_export_files` lists every object in `exports` that is not the kept file of a
    completed export still within its 7 days. Objects younger than an hour are left out,
    so an upload whose request is about to complete is never touched.
  - The script deletes the listed files through the Storage API, in batches of 1000 and at
    most 50 batches per run. It stops with an error if Storage deletes none of a batch, so
    it never loops on the same files.
  - `tidy_records` then marks exports pending for more than 15 minutes as failed, clears
    `file_path` on expired exports whose file is gone, and sets `ip` to null in audit
    entries older than 90 days.

  Every step can run twice safely.

- **The audit guard allows exactly one change.** `private.guard_append_only` now lets an
  update of an `audit_logs` row through only when the sole change is `ip` becoming null.
  Any other change is still refused, including one made together with that change. Only
  `postgres` can update audit entries in the first place. No trigger has to be switched
  off, and nothing takes a table lock.
- **Grants.** Both functions are `security definer` with `search_path = ''`. Only
  `service_role` can execute them.

## Consequences

- pgTAP `015_nightly_tidy` covers:
  - which files go and which stay (the kept file, fresh uploads, other buckets);
  - the record changes and a second run that changes nothing;
  - that the guard allows only the IP removal.
- Unit tests cover the batching and the stop condition. `pnpm test:integration` runs the
  real script against the local stack.
- The app writes no IP addresses yet. The 90-day rule is in place for when it does.
- Retention of other records (old requests, expired invitations) follows section 8 once
  the legal review sets the periods. The job is the place to add them.
