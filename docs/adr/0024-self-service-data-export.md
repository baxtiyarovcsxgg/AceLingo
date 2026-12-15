# 0024. Self-service data export under the user's own session

- Status: Accepted, amended by [0029](0029-nightly-tidy-job.md)
- Date: 2026-12-15

## Context

Task 1.22 starts with the data export of architecture section 8. Revision 6 (U2) keeps the
Supabase secret key out of the app, so the export must run with the user's own session and
RLS. ADR 0012 splits account deletion into a manual procedure; it follows in a second pull
request of the same task.

## Decision

- **`data_requests`** holds export (and, next, deletion) requests: one pending request per kind
  per user. `request_data_export` allows one export at a time and one completed export per 24
  hours, and treats a pending export older than 15 minutes as failed so a crashed request never
  blocks the user. `complete_data_export` fixes the file path to `{user_id}/{request_id}.zip`
  and refuses until that file exists; `fail_data_export` releases a failed attempt. Requests
  are audited (`account.export_requested`).
- **Private `exports` bucket** (10 MiB, ZIP only). Storage policies let a user upload only the
  file of their own pending request (no overwrite), and read, sign and delete only their own
  folder. A new export removes the previous file, so at most one is kept.
- **The ZIP** has one JSON file per user-owned table plus a README in the user's interface
  language. Each table has a reader in `src/modules/privacy/export.ts`; memberships carry the
  organization's or classroom's name, never other members' data. A unit test reads the
  generated database types and fails when a table with a `user_id` column has neither a reader
  nor a written reason in `notExported`.
- **RLS additions**: a student now reads their own school attestations. Classroom memberships
  are exported as RLS shows them today; past classrooms stay hidden, as ADR 0021 requires.
- **Download**: the settings page signs a 24-hour link while the file is kept (7 days).
- **Local stack**: the storage service now starts with `pnpm db:start`, in CI too.

## Consequences

- pgTAP `012_data_export` covers the request rules, the upload policy and another user's view;
  Playwright exports through the UI, unpacks the ZIP, and proves a second user can neither read,
  sign nor delete the first user's file.
- After 7 days the file can no longer be downloaded; removing such files from Storage without a
  new export needs the scheduled tidy job, which is still to be built.
- Export runs inside the request; Phase 2 moves it to background jobs when data grows.
