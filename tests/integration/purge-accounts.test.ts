/**
 * The purge worker against the local Supabase stack (ADR 0028), with the stack's own S3
 * endpoint standing in for the AWS ledger. Run by CI after `pnpm db:reset`:
 *
 *   pnpm test:integration
 *
 * Needs the values `supabase status -o env` prints (API_URL, DB_URL, SECRET_KEY,
 * STORAGE_S3_URL, S3_PROTOCOL_ACCESS_KEY_ID, S3_PROTOCOL_ACCESS_KEY_SECRET) and psql.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { CreateBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { s3Ledger } from "../../scripts/purge-accounts.mjs";

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (eval "$(supabase status -o env)")`);
  return value;
};

const apiUrl = env("API_URL");
const secretKey = env("SECRET_KEY");
const dbUrl = env("DB_URL");
const bucket = `purge-ledger-${Date.now()}`;
const s3 = new S3Client({
  endpoint: env("STORAGE_S3_URL"),
  region: process.env.S3_PROTOCOL_REGION ?? "local",
  forcePathStyle: true,
  credentials: {
    accessKeyId: env("S3_PROTOCOL_ACCESS_KEY_ID"),
    secretAccessKey: env("S3_PROTOCOL_ACCESS_KEY_SECRET"),
  },
});
const admin = createClient(apiUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ledger = s3Ledger({ client: s3, bucket, minRetentionDays: null });

function sql(statement: string) {
  return execFileSync("psql", [dbUrl, "-Atqc", statement], { encoding: "utf8" }).trim();
}

async function createAccount(tag: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `purge-${tag}-${randomUUID().slice(0, 8)}@example.test`,
    password: randomUUID(),
    email_confirm: true,
    user_metadata: {
      display_name: tag,
      residence_country: "UZ",
      terms_accepted: true,
      birth_month: "1990-05",
    },
  });
  if (error) throw error;
  return data.user.id;
}

function makeDue(id: string) {
  sql(`update public.account_state set deletion_requested_at = now() - interval '31 days',
         deletion_scheduled_for = now() - interval '1 day' where user_id = '${id}'`);
}

function runWorker() {
  const result = spawnSync(
    process.execPath,
    [path.resolve(import.meta.dirname, "../../scripts/purge-accounts.mts")],
    {
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test",
        SUPABASE_URL: apiUrl,
        SUPABASE_SECRET_KEY: secretKey,
        PURGE_LEDGER_BUCKET: bucket,
        PURGE_LEDGER_ENDPOINT: env("STORAGE_S3_URL"),
        AWS_REGION: process.env.S3_PROTOCOL_REGION ?? "local",
        AWS_ACCESS_KEY_ID: env("S3_PROTOCOL_ACCESS_KEY_ID"),
        AWS_SECRET_ACCESS_KEY: env("S3_PROTOCOL_ACCESS_KEY_SECRET"),
      },
    },
  );
  return { code: result.status, out: result.stdout + result.stderr };
}

const exists = {
  login: async (id: string) => (await admin.auth.admin.getUserById(id)).data.user !== null,
  profile: (id: string) => sql(`select count(*) from public.profiles where id = '${id}'`) === "1",
  file: async (id: string) =>
    ((await admin.storage.from("exports").list(id)).data ?? []).length > 0,
};

beforeAll(async () => {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
});

describe("purge worker on the local stack", () => {
  it("purges a due account with its login and files, and records it", async () => {
    const due = await createAccount("due");
    const waiting = await createAccount("waiting");
    makeDue(due);
    sql(`update public.account_state set deletion_requested_at = now(),
           deletion_scheduled_for = now() + interval '30 days' where user_id = '${waiting}'`);
    const upload = await admin.storage
      .from("exports")
      .upload(`${due}/export.zip`, new Blob(["zip"], { type: "application/zip" }), {
        contentType: "application/zip",
      });
    expect(upload.error).toBeNull();

    const run = runWorker();
    expect(run.code, run.out).toBe(0);
    expect(run.out).toContain("1 purged");

    expect(exists.profile(due)).toBe(false);
    expect(await exists.login(due)).toBe(false);
    expect(await exists.file(due)).toBe(false);
    expect(await ledger.entries()).toContain(due);
    expect(exists.profile(waiting)).toBe(true);
    expect(sql(`select count(*) from public.audit_logs where action = 'account.purged'`)).not.toBe(
      "0",
    );
  });

  it("purges again an account a restore brought back, and reports one it cannot", async () => {
    // As after a restore: the ledger already holds them, the database has them again.
    const restored = await createAccount("restored");
    makeDue(restored);
    const beforeRequest = await createAccount("before-request");
    for (const id of [restored, beforeRequest]) {
      await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: `entries/${id}.json`, Body: "{}" }),
      );
    }

    const run = runWorker();
    expect(run.code).toBe(1);
    expect(run.out).toContain("1 purged again from the ledger");
    expect(run.out).toContain(
      `${beforeRequest}: purged before but back in the database (no_deletion_requested)`,
    );
    expect(exists.profile(restored)).toBe(false);
    expect(await exists.login(restored)).toBe(false);
    expect(exists.profile(beforeRequest)).toBe(true);

    // A platform admin marks it due again (runbook backup-restore.md); the next run purges it.
    makeDue(beforeRequest);
    const next = runWorker();
    expect(next.code, next.out).toBe(0);
    expect(exists.profile(beforeRequest)).toBe(false);
  });
});
