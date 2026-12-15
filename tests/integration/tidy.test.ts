/**
 * The nightly tidy job against the local Supabase stack (ADR 0029). Same environment as
 * purge-accounts.test.ts.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (eval "$(supabase status -o env)")`);
  return value;
};
const apiUrl = env("API_URL");
const secretKey = env("SECRET_KEY");
const dbUrl = env("DB_URL");
const admin = createClient(apiUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function sql(statement: string) {
  return execFileSync("psql", [dbUrl, "-Atqc", statement], { encoding: "utf8" }).trim();
}

async function upload(name: string) {
  const { error } = await admin.storage
    .from("exports")
    .upload(name, new Blob(["zip"], { type: "application/zip" }), {
      contentType: "application/zip",
    });
  expect(error).toBeNull();
  sql(`update storage.objects set created_at = now() - interval '2 hours'
        where bucket_id = 'exports' and name = '${name}'`);
}

describe("tidy job on the local stack", () => {
  it("removes expired and orphaned export files and keeps the current one", async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email: `tidy-${randomUUID().slice(0, 8)}@example.test`,
      password: randomUUID(),
      email_confirm: true,
      user_metadata: { display_name: "tidy", residence_country: "UZ", terms_accepted: true },
    });
    if (error) throw error;
    const user = data.user.id;
    const [kept, expired] = [randomUUID(), randomUUID()];
    sql(`insert into public.data_requests (id, user_id, kind, status, requested_at, completed_at,
           file_path, file_expires_at) values
         ('${kept}', '${user}', 'export', 'completed', now() - interval '1 day', now() - interval '1 day',
          '${user}/${kept}.zip', now() + interval '6 days'),
         ('${expired}', '${user}', 'export', 'completed', now() - interval '8 days', now() - interval '8 days',
          '${user}/${expired}.zip', now() - interval '1 day')`);
    await upload(`${user}/${kept}.zip`);
    await upload(`${user}/${expired}.zip`);
    await upload(`${user}/orphan.zip`);

    const result = spawnSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../../scripts/tidy.mts")],
      {
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "test",
          SUPABASE_URL: apiUrl,
          SUPABASE_SECRET_KEY: secretKey,
        },
      },
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain("export paths cleared: 1");

    const left = (await admin.storage.from("exports").list(user)).data?.map((f) => f.name);
    expect(left).toEqual([`${kept}.zip`]);
    expect(
      sql(`select coalesce(file_path, 'none') from public.data_requests where id = '${expired}'`),
    ).toBe("none");
  });
});
