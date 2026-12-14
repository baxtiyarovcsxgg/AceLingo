import { describe, expect, it } from "vitest";
import { EnvValidationError, parsePublicEnv, parseServerEnv } from "./schema";

const valid = {
  APP_ENV: "development",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
};

const production = {
  ...valid,
  APP_ENV: "production",
  NEXT_PUBLIC_APP_URL: "https://acelingo.example",
  NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co",
};

function issues(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    if (e instanceof EnvValidationError) return e.issues;
    throw e;
  }
  return [];
}

describe("server environment", () => {
  it("accepts a complete development environment", () => {
    expect(parseServerEnv(valid)).toMatchObject(valid);
  });

  it.each(Object.keys(valid))("fails when %s is missing", (key) => {
    const env: Record<string, string | undefined> = { ...valid, [key]: undefined };
    expect(issues(() => parseServerEnv(env)).join()).toContain(key);
  });

  it("treats an empty value as missing", () => {
    const found = issues(() => parseServerEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "" }));
    expect(found.join()).toContain("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("rejects an unknown APP_ENV", () => {
    expect(issues(() => parseServerEnv({ ...valid, APP_ENV: "prod" })).join()).toContain("APP_ENV");
  });

  it("rejects a legacy anon JWT in place of the publishable key", () => {
    const found = issues(() =>
      parseServerEnv({ ...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "eyJhbGciOi..." }),
    );
    expect(found.join()).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  });

  it("allows the secret key locally but checks its format", () => {
    expect(
      parseServerEnv({ ...valid, SUPABASE_SECRET_KEY: "sb_secret_x" }).SUPABASE_SECRET_KEY,
    ).toBe("sb_secret_x");
    expect(
      issues(() => parseServerEnv({ ...valid, SUPABASE_SECRET_KEY: "nope" })).join(),
    ).toContain("SUPABASE_SECRET_KEY");
  });

  it("accepts production with https and no secret key", () => {
    expect(parseServerEnv(production).APP_ENV).toBe("production");
  });

  it("refuses the secret key in a deployed environment", () => {
    const found = issues(() =>
      parseServerEnv({ ...production, SUPABASE_SECRET_KEY: "sb_secret_x" }),
    );
    expect(found.join()).toContain("SUPABASE_SECRET_KEY");
  });

  it("requires https outside development", () => {
    const found = issues(() =>
      parseServerEnv({ ...production, NEXT_PUBLIC_APP_URL: "http://acelingo.example" }),
    );
    expect(found.join()).toContain("NEXT_PUBLIC_APP_URL");
  });

  it("never puts values in the error message", () => {
    const secret = "sb_secret_should_not_leak";
    const error = (() => {
      try {
        parseServerEnv({ ...production, SUPABASE_SECRET_KEY: secret });
      } catch (e) {
        return e as Error;
      }
    })();
    expect(error?.message).not.toContain(secret);
  });
});

describe("public environment", () => {
  it("contains only NEXT_PUBLIC_ variables", () => {
    const env = parsePublicEnv({ ...valid, SUPABASE_SECRET_KEY: "sb_secret_x" });
    expect(Object.keys(env).every((k) => k.startsWith("NEXT_PUBLIC_"))).toBe(true);
  });
});

describe("OAuth providers", () => {
  it("defaults to none", () => {
    expect(parsePublicEnv(valid).NEXT_PUBLIC_AUTH_PROVIDERS).toEqual([]);
  });

  it("parses a comma-separated list without duplicates", () => {
    expect(
      parsePublicEnv({ ...valid, NEXT_PUBLIC_AUTH_PROVIDERS: " google, google " })
        .NEXT_PUBLIC_AUTH_PROVIDERS,
    ).toEqual(["google"]);
  });

  it("rejects an unknown provider", () => {
    expect(
      issues(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_AUTH_PROVIDERS: "google,myspace" })),
    ).toEqual(['NEXT_PUBLIC_AUTH_PROVIDERS: unknown provider "myspace"']);
  });
});
