import "server-only";
import { strToU8, zipSync } from "fflate";
import type { createClient } from "@/lib/supabase/server";
import { type ExportedTable, exportedTables, exportFileName } from "./tables";

type Client = Awaited<ReturnType<typeof createClient>>;
type Rows = Record<string, unknown>[];

/**
 * One reader per exported table. Each runs under the user's own session, so RLS decides what
 * is included; filters on the user's id keep other people's rows out where RLS would show
 * them (for example a teacher's view of their students). Memberships carry the organization's
 * or classroom's name and type, never other members' data.
 */
const readers: Record<ExportedTable, (supabase: Client, userId: string) => PromiseLike<Rows>> = {
  profiles: (s, id) =>
    s
      .from("profiles")
      .select("display_name, avatar_path, created_at, updated_at")
      .eq("id", id)
      .then(rows),
  account_state: (s, id) => s.from("account_state").select("*").eq("user_id", id).then(rows),
  user_settings: (s, id) => s.from("user_settings").select("*").eq("user_id", id).then(rows),
  consent_records: (s, id) =>
    s.from("consent_records").select("*").eq("user_id", id).order("created_at").then(rows),
  learner_languages: (s, id) =>
    s.from("learner_languages").select("*").eq("user_id", id).then(rows),
  learner_level_events: (s, id) =>
    s
      .from("learner_level_events")
      .select("*, proficiency_levels(code)")
      .eq("user_id", id)
      .order("recorded_at")
      .then(rows),
  organization_members: (s, id) =>
    s
      .from("organization_members")
      .select("role, status, created_at, revoked_at, organizations(name, type)")
      .eq("user_id", id)
      .then(rows),
  classroom_members: (s, id) =>
    s
      .from("classroom_members")
      .select("role, status, created_at, removed_at, classrooms(name, language_code)")
      .eq("user_id", id)
      .then(rows),
  student_attestations: (s, id) =>
    s
      .from("student_attestations")
      .select("basis, statement_version, attested_at, revoked_at, organizations(name)")
      .eq("user_id", id)
      .then(rows),
  data_requests: (s, id) =>
    s
      .from("data_requests")
      .select("kind, status, requested_at, scheduled_for, completed_at")
      .eq("user_id", id)
      .order("requested_at")
      .then(rows),
};

function rows({ data, error }: { data: unknown; error: { message: string } | null }): Rows {
  if (error) throw new Error(`export read failed: ${error.message}`);
  return (data ?? []) as Rows;
}

/** Reads every exported table and packs them, with a readable summary, into one ZIP. */
export async function buildExportZip(
  supabase: Client,
  userId: string,
  readme: string,
): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = { "README.txt": strToU8(readme) };
  const results = await Promise.all(
    exportedTables.map(async (table) => [table, await readers[table](supabase, userId)] as const),
  );
  for (const [table, data] of results) {
    files[exportFileName(table)] = strToU8(`${JSON.stringify(data, null, 2)}\n`);
  }
  return zipSync(files, { level: 6 });
}
