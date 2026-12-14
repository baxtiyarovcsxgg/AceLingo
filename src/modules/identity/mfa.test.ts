import { describe, expect, it } from "vitest";
import {
  type Assurance,
  isChallengeTarget,
  needsChallenge,
  nextAuthenticatorName,
  qrCodeDataUrl,
} from "./mfa";
import { mfaErrorCode, totpCodeSchema } from "./schemas";

const factor = { id: "f1", name: "totp 1" };

describe("AAL guard", () => {
  const cases: Array<[string, Assurance, boolean]> = [
    ["signed out", { level: null, factors: [] }, false],
    ["aal1 without an authenticator", { level: "aal1", factors: [] }, false],
    ["aal1 with an authenticator", { level: "aal1", factors: [factor] }, true],
    ["aal2 with an authenticator", { level: "aal2", factors: [factor] }, false],
    ["aal2 after the last authenticator was removed", { level: "aal2", factors: [] }, false],
    [
      "aal1 with a main and a backup authenticator",
      { level: "aal1", factors: [factor, { id: "f2", name: "totp 2" }] },
      true,
    ],
  ];
  it.each(cases)("%s", (_, assurance, expected) => {
    expect(needsChallenge(assurance)).toBe(expected);
  });
});

describe("challenge targets", () => {
  it("allows only known places to continue to", () => {
    expect(isChallengeTarget("reset")).toBe(true);
    expect(isChallengeTarget("security")).toBe(true);
    expect(isChallengeTarget("https://evil.example")).toBe(false);
    expect(isChallengeTarget("/dashboard")).toBe(false);
    expect(isChallengeTarget("toString")).toBe(false);
    expect(isChallengeTarget(undefined)).toBe(false);
  });
});

describe("authenticator setup", () => {
  it("picks the next free name", () => {
    expect(nextAuthenticatorName([], "totp")).toBe("totp 1");
    expect(nextAuthenticatorName(["totp 1"], "totp")).toBe("totp 2");
    expect(nextAuthenticatorName(["totp 2"], "totp")).toBe("totp 1");
  });

  it("turns raw SVG into a data URL and keeps data URLs", () => {
    expect(qrCodeDataUrl("<svg/>")).toBe("data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E");
    expect(qrCodeDataUrl("data:image/svg+xml;utf-8,<svg/>")).toBe(
      "data:image/svg+xml;utf-8,<svg/>",
    );
  });

  it("accepts six digits, with the spaces apps show", () => {
    expect(totpCodeSchema.parse({ code: "123 456" }).code).toBe("123456");
    expect(totpCodeSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(totpCodeSchema.safeParse({ code: "abcdef" }).error?.issues[0]?.message).toBe(
      "mfaCodeFormat",
    );
  });

  it("maps Supabase MFA errors", () => {
    expect(mfaErrorCode("mfa_verification_failed")).toBe("mfaCodeInvalid");
    expect(mfaErrorCode("mfa_challenge_expired")).toBe("mfaCodeInvalid");
    expect(mfaErrorCode("insufficient_aal")).toBe("mfaRequired");
    expect(mfaErrorCode("over_request_rate_limit")).toBe("rateLimited");
    expect(mfaErrorCode(undefined)).toBe("unexpected");
  });
});
