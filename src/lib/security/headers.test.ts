import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce, nonceFromCsp, staticSecurityHeaders } from "./headers";

const base = {
  nonce: "abc123==",
  supabaseUrl: "https://project.supabase.co/",
  development: false,
  https: true,
};

function directive(policy: string, name: string) {
  return policy
    .split("; ")
    .find((part) => part.startsWith(`${name} `) || part === name)
    ?.split(" ")
    .slice(1);
}

describe("content security policy", () => {
  it("allows scripts only with the nonce, never inline or eval in production", () => {
    const policy = contentSecurityPolicy(base);
    expect(directive(policy, "script-src")).toEqual([
      "'self'",
      "'nonce-abc123=='",
      "'strict-dynamic'",
    ]);
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it("adds eval only for next dev", () => {
    expect(
      directive(contentSecurityPolicy({ ...base, development: true }), "script-src"),
    ).toContain("'unsafe-eval'");
  });

  it("blocks framing, plugins and base changes, and allows Supabase", () => {
    const policy = contentSecurityPolicy(base);
    expect(directive(policy, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(policy, "object-src")).toEqual(["'none'"]);
    expect(directive(policy, "base-uri")).toEqual(["'self'"]);
    expect(directive(policy, "connect-src")).toEqual(["'self'", "https://project.supabase.co"]);
    expect(policy.endsWith("upgrade-insecure-requests")).toBe(true);
    expect(contentSecurityPolicy({ ...base, https: false })).not.toContain(
      "upgrade-insecure-requests",
    );
  });

  it("lets the browser report errors to Sentry only when monitoring is on", () => {
    const policy = contentSecurityPolicy({ ...base, sentryOrigin: "https://o1.ingest.sentry.io" });
    expect(directive(policy, "connect-src")).toEqual([
      "'self'",
      "https://project.supabase.co",
      "https://o1.ingest.sentry.io",
    ]);
  });

  it("reads the nonce back from the policy", () => {
    expect(nonceFromCsp(contentSecurityPolicy(base))).toBe("abc123==");
    expect(nonceFromCsp(null)).toBeUndefined();
  });

  it("creates a fresh 128-bit nonce each time", () => {
    const a = createNonce();
    expect(atob(a)).toHaveLength(16);
    expect(createNonce()).not.toBe(a);
  });
});

describe("static security headers", () => {
  it("sends HSTS only over https", () => {
    const keys = (https: boolean) => staticSecurityHeaders({ https }).map((h) => h.key);
    expect(keys(true)).toContain("Strict-Transport-Security");
    expect(keys(false)).not.toContain("Strict-Transport-Security");
    expect(keys(false)).toEqual(
      expect.arrayContaining(["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy"]),
    );
  });
});
