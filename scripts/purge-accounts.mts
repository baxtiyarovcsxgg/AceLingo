/**
 * Automated account purge (ADR 0028). Runs daily from .github/workflows/purge-accounts.yml,
 * and by hand right after a database restore (docs/runbooks/backup-restore.md).
 *
 * 1. Replay the ledger: every user id in it was purged once. If the database holds that person
 *    again (a restore brought them back, or an earlier run stopped half-way), purge them again
 *    and remove any Storage files left in their folders.
 * 2. Purge every due account: claim it (it can no longer be kept), write its id to the ledger,
 *    then remove its rows and login in one transaction, then its Storage files.
 * 3. Write a checkpoint with the counts, so a missing day is visible.
 *
 * The ledger is an S3 bucket with Object Lock in compliance mode: nothing, not even the AWS
 * account root, can change or delete an entry before its retention ends. It lives outside
 * Supabase, so no database backup can roll it back. It holds random user ids and dates only.
 *
 *   SUPABASE_URL=… SUPABASE_SECRET_KEY=… PURGE_LEDGER_BUCKET=… AWS_REGION=eu-central-1 \
 *     node scripts/purge-accounts.mts
 *
 * AWS credentials come from the standard environment (in CI, a role assumed through GitHub
 * OIDC). PURGE_LEDGER_ENDPOINT points the ledger at another S3 endpoint (the local Supabase
 * stack in tests); with it, the Object Lock check is skipped, so production never sets it.
 */
import { fileURLToPath } from "node:url";
import {
  GetObjectLockConfigurationCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ClaimResult =
  | "claimed"
  | "not_found"
  | "no_deletion_requested"
  | "grace_period_running"
  | "attestations_signed_by_user";

export type LedgerStatus = {
  user_id: string;
  has_profile: boolean;
  has_login: boolean;
  /** "<bucket>/<path>" */
  files: string[];
};

/** The project's database, through the service_role-only functions of ADR 0028. */
export interface PurgeDatabase {
  dueAccounts(limit: number): Promise<{ user_id: string; blocked: string | null }[]>;
  claim(userId: string): Promise<ClaimResult>;
  purgeClaimed(userId: string): Promise<void>;
  ledgerStatus(userIds: string[]): Promise<LedgerStatus[]>;
  removeFiles(paths: string[]): Promise<void>;
}

/** The write-once record of purged user ids. */
export interface PurgeLedger {
  /** Throws unless the store really is write-once with long enough retention. */
  verify(): Promise<void>;
  /** Records a user id; recording an id twice is harmless. */
  record(userId: string, at: Date): Promise<void>;
  entries(): Promise<string[]>;
  checkpoint(summary: RunSummary, at: Date): Promise<void>;
  /** Days (YYYY-MM-DD) with at least one checkpoint, from `since` on. */
  checkpointDays(since: Date): Promise<Set<string>>;
}

export type Problem = { userId: string; reason: string };

export type RunSummary = {
  purged: number;
  reapplied: number;
  filesRemoved: number;
  ledgerEntries: number;
  problems: Problem[];
  /** Days among the last seven without a checkpoint (the worker did not run). */
  missedDays: string[];
};

export const dueBatch = 1000;
export const statusBatch = 500;

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Days in the seven before `now` that have no checkpoint. */
export function missingDays(present: Set<string>, now: Date): string[] {
  const missing: string[] = [];
  for (let back = 7; back >= 1; back--) {
    const d = day(new Date(now.getTime() - back * 86_400_000));
    if (!present.has(d)) missing.push(d);
  }
  return missing;
}

/** One run of the worker. Never throws for a single account: its problem is reported. */
export async function runPurge(
  db: PurgeDatabase,
  ledger: PurgeLedger,
  now: () => Date = () => new Date(),
): Promise<RunSummary> {
  await ledger.verify();
  const summary: RunSummary = {
    purged: 0,
    reapplied: 0,
    filesRemoved: 0,
    ledgerEntries: 0,
    problems: [],
    missedDays: [],
  };
  const started = now();
  // Read before this run writes its own checkpoint, so earlier gaps are reported.
  summary.missedDays = missingDays(
    await ledger.checkpointDays(new Date(started.getTime() - 8 * 86_400_000)),
    started,
  );

  const removeLeftovers = async (status: LedgerStatus) => {
    if (status.files.length === 0) return;
    await db.removeFiles(status.files);
    summary.filesRemoved += status.files.length;
  };

  // 1. Replay the ledger.
  const entries = await ledger.entries();
  summary.ledgerEntries = entries.length;
  for (const batch of chunks(entries, statusBatch)) {
    for (const status of await db.ledgerStatus(batch)) {
      try {
        if (status.has_profile || status.has_login) {
          const claim = await db.claim(status.user_id);
          if (claim !== "claimed") {
            // In the ledger, so purged before, but the database no longer says it is due:
            // a restore to a point before the request. Only a platform admin purges it.
            summary.problems.push({
              userId: status.user_id,
              reason: `purged before but back in the database (${claim})`,
            });
            continue;
          }
          await db.purgeClaimed(status.user_id);
          summary.reapplied++;
        }
        await removeLeftovers(status);
      } catch (error) {
        summary.problems.push({ userId: status.user_id, reason: message(error) });
      }
    }
  }

  // 2. Purge every due account.
  for (const due of await db.dueAccounts(dueBatch)) {
    if (due.blocked) {
      summary.problems.push({ userId: due.user_id, reason: due.blocked });
      continue;
    }
    try {
      const claim = await db.claim(due.user_id);
      // Kept or gone since the list was read: nothing to do.
      if (claim === "no_deletion_requested" || claim === "not_found") continue;
      if (claim !== "claimed") {
        summary.problems.push({ userId: due.user_id, reason: claim });
        continue;
      }
      // The ledger first: once it holds the id, no restore can bring the person back for good.
      await ledger.record(due.user_id, now());
      await db.purgeClaimed(due.user_id);
      summary.purged++;
      for (const status of await db.ledgerStatus([due.user_id])) await removeLeftovers(status);
    } catch (error) {
      summary.problems.push({ userId: due.user_id, reason: message(error) });
    }
  }

  // 3. Checkpoint.
  await ledger.checkpoint(summary, now());
  return summary;
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------
export function supabaseDatabase(url: string, secretKey: string): PurgeDatabase {
  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await supabase.rpc(fn as never, args as never);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };
  return {
    dueAccounts: (limit) => rpc("purge_due_accounts", { p_limit: limit }),
    claim: (userId) => rpc("purge_claim_account", { p_user: userId }),
    purgeClaimed: (userId) => rpc("purge_claimed_account", { p_user: userId }),
    ledgerStatus: (userIds) => rpc("purge_ledger_status", { p_users: userIds }),
    async removeFiles(paths) {
      const byBucket = new Map<string, string[]>();
      for (const path of paths) {
        const slash = path.indexOf("/");
        const bucket = path.slice(0, slash);
        byBucket.set(bucket, [...(byBucket.get(bucket) ?? []), path.slice(slash + 1)]);
      }
      for (const [bucket, names] of byBucket) {
        for (const batch of chunks(names, 1000)) {
          const { error } = await supabase.storage.from(bucket).remove(batch);
          if (error) throw new Error(`storage ${bucket}: ${error.message}`);
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------
// S3 ledger
// ---------------------------------------------------------------------------
export type S3LedgerOptions = {
  client: S3Client;
  bucket: string;
  /** Require Object Lock in compliance mode with at least this many days of retention. */
  minRetentionDays: number | null;
};

export function retentionDays(rule: { Days?: number; Years?: number } | undefined) {
  if (!rule) return 0;
  return (rule.Days ?? 0) + (rule.Years ?? 0) * 365;
}

export function s3Ledger({ client, bucket, minRetentionDays }: S3LedgerOptions): PurgeLedger {
  const list = async (prefix: string) => {
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const page = await client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
      );
      for (const item of page.Contents ?? []) if (item.Key) keys.push(item.Key);
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return keys;
  };
  const put = async (key: string, body: unknown) => {
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: JSON.stringify(body),
          ContentType: "application/json",
          // Never replace an entry; a second write of the same id is a no-op.
          IfNoneMatch: "*",
        }),
      );
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status !== 412) throw error;
    }
  };

  return {
    async verify() {
      if (minRetentionDays === null) return;
      const { ObjectLockConfiguration: config } = await client.send(
        new GetObjectLockConfigurationCommand({ Bucket: bucket }),
      );
      const retention = config?.Rule?.DefaultRetention;
      if (config?.ObjectLockEnabled !== "Enabled" || retention?.Mode !== "COMPLIANCE") {
        throw new Error("the ledger bucket has no Object Lock in compliance mode");
      }
      if (retentionDays(retention) < minRetentionDays) {
        throw new Error(`the ledger keeps entries for less than ${minRetentionDays} days`);
      }
    },
    record: (userId, at) =>
      put(`entries/${userId}.json`, { version: 1, user_id: userId, recorded_at: at.toISOString() }),
    async entries() {
      return (await list("entries/"))
        .map((key) => key.slice("entries/".length, -".json".length))
        .filter((id) => uuidPattern.test(id));
    },
    checkpoint: (summary, at) =>
      put(`checkpoints/${day(at)}/${at.toISOString()}.json`, {
        version: 1,
        at: at.toISOString(),
        purged: summary.purged,
        reapplied: summary.reapplied,
        files_removed: summary.filesRemoved,
        ledger_entries: summary.ledgerEntries,
        problems: summary.problems.length,
      }),
    async checkpointDays(since) {
      const days = new Set<string>();
      for (const key of await list("checkpoints/")) {
        const d = key.split("/")[1];
        if (d && d >= day(since)) days.add(d);
      }
      return days;
    },
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function main() {
  const endpoint = process.env.PURGE_LEDGER_ENDPOINT || undefined;
  const client = new S3Client({
    region: process.env.AWS_REGION || "eu-central-1",
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
  const ledger = s3Ledger({
    client,
    bucket: required("PURGE_LEDGER_BUCKET"),
    minRetentionDays: endpoint ? null : Number(process.env.PURGE_LEDGER_MIN_RETENTION_DAYS || 365),
  });
  if (endpoint) console.warn("Purge: custom ledger endpoint, Object Lock is not checked.");
  const db = supabaseDatabase(required("SUPABASE_URL"), required("SUPABASE_SECRET_KEY"));

  const summary = await runPurge(db, ledger);
  console.log(
    `Purge: ${summary.purged} purged, ${summary.reapplied} purged again from the ledger, ` +
      `${summary.filesRemoved} files removed, ${summary.ledgerEntries} ledger entries.`,
  );
  for (const d of summary.missedDays) console.warn(`Purge: no run recorded on ${d}.`);
  // User ids only: platform admins need them to follow the runbook.
  for (const p of summary.problems) console.error(`Purge: ${p.userId}: ${p.reason}`);
  if (summary.problems.length > 0) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`Purge: ${message(error)}`);
    process.exit(1);
  });
}
