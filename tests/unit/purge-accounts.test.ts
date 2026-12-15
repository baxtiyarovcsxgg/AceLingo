import { describe, expect, it } from "vitest";
import {
  type ClaimResult,
  type LedgerStatus,
  missingDays,
  type PurgeDatabase,
  type PurgeLedger,
  retentionDays,
  runPurge,
  type RunSummary,
} from "../../scripts/purge-accounts.mjs";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const C = "aaaaaaaa-0000-4000-8000-000000000003";
const now = new Date("2026-12-15T03:00:00Z");

type Person = {
  profile: boolean;
  login: boolean;
  files: string[];
  due: boolean;
  requested: boolean;
  attested?: boolean;
  claimed?: boolean;
};

/** An in-memory database that applies the same rules as the SQL functions. */
function fakeDatabase(people: Record<string, Person>, log: string[]) {
  const db: PurgeDatabase = {
    async dueAccounts() {
      return Object.entries(people)
        .filter(([, p]) => p.profile && p.requested && p.due)
        .map(([user_id, p]) => ({
          user_id,
          blocked: p.attested ? "attestations_signed_by_user" : null,
        }));
    },
    async claim(id): Promise<ClaimResult> {
      const p = people[id];
      if (!p?.profile) return "not_found";
      if (!p.requested) return "no_deletion_requested";
      if (!p.due) return "grace_period_running";
      if (p.attested) return "attestations_signed_by_user";
      p.claimed = true;
      log.push(`claim ${id}`);
      return "claimed";
    },
    async purgeClaimed(id) {
      const p = people[id]!;
      if (!p.claimed) throw new Error("not_claimed");
      Object.assign(p, { profile: false, login: false, requested: false, claimed: false });
      log.push(`purge ${id}`);
    },
    async ledgerStatus(ids): Promise<LedgerStatus[]> {
      return [...new Set(ids)].map((id) => {
        const p = people[id];
        return {
          user_id: id,
          has_profile: p?.profile ?? false,
          has_login: p?.login ?? false,
          files: p?.files ?? [],
        };
      });
    },
    async removeFiles(paths) {
      for (const p of Object.values(people)) p.files = p.files.filter((f) => !paths.includes(f));
      log.push(`remove ${paths.join(",")}`);
    },
  };
  return db;
}

function fakeLedger(
  initial: string[],
  log: string[],
  options: { failRecord?: boolean; days?: string[] } = {},
) {
  const entries = new Set(initial);
  const checkpoints: RunSummary[] = [];
  const ledger: PurgeLedger = {
    async verify() {},
    async record(id) {
      if (options.failRecord) throw new Error("ledger unavailable");
      entries.add(id);
      log.push(`ledger ${id}`);
    },
    async entries() {
      return [...entries];
    },
    async checkpoint(summary) {
      checkpoints.push(summary);
    },
    async checkpointDays() {
      // By default the worker ran on each of the last seven days.
      return new Set(options.days ?? missingDays(new Set(), now));
    },
  };
  return { ledger, entries, checkpoints };
}

const due = (extra: Partial<Person> = {}): Person => ({
  profile: true,
  login: true,
  files: [],
  due: true,
  requested: true,
  ...extra,
});

describe("purge worker", () => {
  it("claims, records in the ledger, purges, then removes files, in that order", async () => {
    const log: string[] = [];
    const people = { [A]: due({ files: [`exports/${A}/x.zip`] }) };
    const { ledger, entries, checkpoints } = fakeLedger([], log);
    const summary = await runPurge(fakeDatabase(people, log), ledger, () => now);
    expect(log).toEqual([`claim ${A}`, `ledger ${A}`, `purge ${A}`, `remove exports/${A}/x.zip`]);
    expect(entries.has(A)).toBe(true);
    expect(summary).toMatchObject({ purged: 1, reapplied: 0, filesRemoved: 1, problems: [] });
    expect(checkpoints).toHaveLength(1);
  });

  it("does not purge when the ledger cannot be written", async () => {
    const log: string[] = [];
    const people = { [A]: due() };
    const { ledger } = fakeLedger([], log, { failRecord: true });
    const summary = await runPurge(fakeDatabase(people, log), ledger, () => now);
    expect(people[A]!.profile).toBe(true);
    expect(summary.purged).toBe(0);
    expect(summary.problems).toEqual([{ userId: A, reason: "ledger unavailable" }]);
  });

  it("purges again a person a restore brought back, and removes leftover files", async () => {
    const log: string[] = [];
    const people = {
      [A]: due(), // restored with its due request
      [B]: { ...due(), profile: false, login: false, files: [`exports/${B}/y.zip`] },
    };
    const { ledger } = fakeLedger([A, B], log);
    const summary = await runPurge(fakeDatabase(people, log), ledger, () => now);
    expect(people[A]!.profile).toBe(false);
    expect(people[B]!.files).toEqual([]);
    expect(summary).toMatchObject({ purged: 0, reapplied: 1, filesRemoved: 1, ledgerEntries: 2 });
    // Not written to the ledger twice.
    expect(log).not.toContain(`ledger ${A}`);
  });

  it("reports a person in the ledger whom the database no longer marks as due", async () => {
    const log: string[] = [];
    const people = { [A]: due({ requested: false, due: false }) };
    const { ledger } = fakeLedger([A], log);
    const summary = await runPurge(fakeDatabase(people, log), ledger, () => now);
    expect(people[A]!.profile).toBe(true);
    expect(summary.problems).toEqual([
      { userId: A, reason: "purged before but back in the database (no_deletion_requested)" },
    ]);
  });

  it("reports accounts blocked by an attestation and keeps going", async () => {
    const log: string[] = [];
    const people = { [A]: due({ attested: true }), [B]: due(), [C]: due({ due: false }) };
    const { ledger } = fakeLedger([], log);
    const summary = await runPurge(fakeDatabase(people, log), ledger, () => now);
    expect(summary.problems).toEqual([{ userId: A, reason: "attestations_signed_by_user" }]);
    expect(summary.purged).toBe(1);
    expect(people[C]!.profile).toBe(true);
  });

  it("refuses to run when the ledger is not write-once", async () => {
    const log: string[] = [];
    const { ledger } = fakeLedger([], log);
    ledger.verify = async () => {
      throw new Error("the ledger bucket has no Object Lock in compliance mode");
    };
    const people = { [A]: due() };
    await expect(runPurge(fakeDatabase(people, log), ledger, () => now)).rejects.toThrow(
      "Object Lock",
    );
    expect(people[A]!.profile).toBe(true);
  });

  it("lists the days of the last week without a run", async () => {
    expect(missingDays(new Set(["2026-12-10", "2026-12-12", "2026-12-14"]), now)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-11",
      "2026-12-13",
    ]);
    const log: string[] = [];
    const { ledger } = fakeLedger([], log, { days: ["2026-12-14"] });
    const summary = await runPurge(fakeDatabase({}, log), ledger, () => now);
    expect(summary.missedDays).toHaveLength(6);
  });

  it("counts retention in days or years", () => {
    expect(retentionDays({ Days: 400 })).toBe(400);
    expect(retentionDays({ Years: 1 })).toBe(365);
    expect(retentionDays(undefined)).toBe(0);
  });
});
