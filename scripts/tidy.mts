/**
 * Nightly tidy job (ADR 0029). Runs daily from .github/workflows/nightly-tidy.yml.
 *
 * 1. Removes export files nobody can download any more: expired ones (after 7 days) and
 *    files whose export never completed. The database lists them (`tidy_export_files`);
 *    Storage objects can only be deleted through the Storage API.
 * 2. Then fixes the records (`tidy_records`): stale pending exports fail, expired exports stop
 *    pointing at their removed file, and IP addresses in audit entries older than 90 days go.
 *
 *   SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/tidy.mts
 */
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

export interface TidyDatabase {
  exportFilesToRemove(limit: number): Promise<string[]>;
  /** Returns how many files Storage removed. */
  removeExportFiles(names: string[]): Promise<number>;
  tidyRecords(): Promise<Record<string, number>>;
}

export type TidySummary = { filesRemoved: number; records: Record<string, number> };

export const fileBatch = 1000;
/** Upper bound on batches per run; the next night continues. */
export const maxBatches = 50;

export async function runTidy(db: TidyDatabase): Promise<TidySummary> {
  let filesRemoved = 0;
  for (let round = 0; round < maxBatches; round++) {
    const names = await db.exportFilesToRemove(fileBatch);
    if (names.length === 0) break;
    const removed = await db.removeExportFiles(names);
    // Storage removed nothing although the database still lists the files: stop, or the
    // same batch would be listed again and again.
    if (removed === 0) throw new Error(`Storage removed none of ${names.length} export files`);
    filesRemoved += removed;
    if (names.length < fileBatch) break;
  }
  return { filesRemoved, records: await db.tidyRecords() };
}

export function supabaseTidyDatabase(url: string, secretKey: string): TidyDatabase {
  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    async exportFilesToRemove(limit) {
      const { data, error } = await supabase.rpc(
        "tidy_export_files" as never,
        {
          p_limit: limit,
        } as never,
      );
      if (error) throw new Error(`tidy_export_files: ${error.message}`);
      return (data as string[] | null) ?? [];
    },
    async removeExportFiles(names) {
      const { data, error } = await supabase.storage.from("exports").remove(names);
      if (error) throw new Error(`storage exports: ${error.message}`);
      return data.length;
    },
    async tidyRecords() {
      const { data, error } = await supabase.rpc("tidy_records" as never);
      if (error) throw new Error(`tidy_records: ${error.message}`);
      return data as Record<string, number>;
    },
  };
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  const summary = await runTidy(supabaseTidyDatabase(url, key));
  const records = Object.entries(summary.records)
    .map(([name, count]) => `${name.replaceAll("_", " ")}: ${count}`)
    .join(", ");
  console.log(`Tidy: ${summary.filesRemoved} export files removed; ${records}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`Tidy: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
