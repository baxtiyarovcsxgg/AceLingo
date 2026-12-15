/**
 * Which database tables hold a user's own data, and how the export treats each (architecture
 * section 8). A unit test reads the generated database types and fails when a table with a
 * `user_id` column is in neither list, so a new user-owned table cannot be forgotten.
 */
export const exportedTables = [
  "profiles",
  "account_state",
  "user_settings",
  "consent_records",
  "learner_languages",
  "learner_level_events",
  "organization_members",
  "classroom_members",
  "student_attestations",
  "data_requests",
] as const;
export type ExportedTable = (typeof exportedTables)[number];

/** Tables with a `user_id` column that are not exported, and why. */
export const notExported: Record<string, string> = {};

/** File name inside the ZIP for each table. */
export function exportFileName(table: ExportedTable) {
  return `${table}.json`;
}

/** The download name the user sees, e.g. "acelingo-export-2026-12-15.zip". */
export function exportDownloadName(completedAt: Date) {
  return `acelingo-export-${completedAt.toISOString().slice(0, 10)}.zip`;
}

/** Export refusals mapped to `Privacy.errors` keys. */
export function exportErrorCode(message: string | undefined) {
  switch (message) {
    case "export_in_progress":
      return "inProgress";
    case "export_rate_limited":
      return "rateLimited";
    default:
      return "unexpected";
  }
}
