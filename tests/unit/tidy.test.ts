import { describe, expect, it } from "vitest";
import { fileBatch, runTidy, type TidyDatabase } from "../../scripts/tidy.mjs";

function fakeDatabase(files: string[], options: { removes?: boolean } = {}) {
  const calls: string[] = [];
  const db: TidyDatabase = {
    async exportFilesToRemove(limit) {
      calls.push("list");
      return files.slice(0, limit);
    },
    async removeExportFiles(names) {
      calls.push(`remove ${names.length}`);
      if (options.removes === false) return 0;
      files.splice(0, names.length);
      return names.length;
    },
    async tidyRecords() {
      calls.push("records");
      return { stale_exports_failed: 1 };
    },
  };
  return { db, calls };
}

describe("tidy job", () => {
  it("removes the files first, then fixes the records", async () => {
    const { db, calls } = fakeDatabase(["u/a.zip", "u/b.zip"]);
    const summary = await runTidy(db);
    expect(calls).toEqual(["list", "remove 2", "records"]);
    expect(summary).toEqual({ filesRemoved: 2, records: { stale_exports_failed: 1 } });
  });

  it("works through more files than one batch", async () => {
    const files = Array.from({ length: fileBatch + 5 }, (_, i) => `u/${i}.zip`);
    const { db, calls } = fakeDatabase(files);
    const summary = await runTidy(db);
    expect(summary.filesRemoved).toBe(fileBatch + 5);
    expect(calls).toEqual(["list", `remove ${fileBatch}`, "list", "remove 5", "records"]);
  });

  it("stops when Storage removes nothing, instead of looping", async () => {
    const { db, calls } = fakeDatabase(["u/a.zip"], { removes: false });
    await expect(runTidy(db)).rejects.toThrow("Storage removed none of 1 export files");
    expect(calls).not.toContain("records");
  });

  it("with nothing to remove, only fixes the records", async () => {
    const { db, calls } = fakeDatabase([]);
    expect((await runTidy(db)).filesRemoved).toBe(0);
    expect(calls).toEqual(["list", "records"]);
  });
});
