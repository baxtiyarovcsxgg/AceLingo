import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  exportDownloadName,
  exportedTables,
  exportErrorCode,
  exportFileName,
  notExported,
} from "./tables";

/** Table names whose Row type has a `user_id` column, read from the generated types. */
function tablesWithUserId() {
  const source = readFileSync(join(process.cwd(), "src/lib/supabase/database.types.ts"), "utf8");
  const schema = source.slice(source.indexOf("  public: {"));
  const tables = schema.slice(0, schema.indexOf("    Views: {"));
  const names: string[] = [];
  for (const match of tables.matchAll(/^ {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\};/gm)) {
    if (/^ {10}user_id\??: /m.test(match[2]!)) names.push(match[1]!);
  }
  return names;
}

describe("data export coverage", () => {
  it("finds the user-owned tables in the generated types", () => {
    expect(tablesWithUserId()).toEqual(expect.arrayContaining(["account_state", "data_requests"]));
  });

  it("exports or explains every table with a user_id column", () => {
    const covered = new Set<string>([...exportedTables, ...Object.keys(notExported)]);
    expect(tablesWithUserId().filter((table) => !covered.has(table))).toEqual([]);
  });

  it("names files and downloads predictably", () => {
    expect(exportFileName("profiles")).toBe("profiles.json");
    expect(exportDownloadName(new Date("2026-12-15T10:00:00Z"))).toBe(
      "acelingo-export-2026-12-15.zip",
    );
  });

  it("maps database refusals to message keys", () => {
    expect(exportErrorCode("export_rate_limited")).toBe("rateLimited");
    expect(exportErrorCode("export_in_progress")).toBe("inProgress");
    expect(exportErrorCode("other")).toBe("unexpected");
  });
});
