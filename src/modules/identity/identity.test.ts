import { describe, expect, it } from "vitest";
import { countryCodes, countryOptions } from "./countries";
import { hasRecentRecovery, recoveryWindowSeconds } from "./recovery";
import { isGuestOnlyPath, isProtectedPath, resetPasswordPath, splitLocale } from "./routes";
import {
  birthMonthValue,
  declarationSchema,
  eligibilityErrorCode,
  forgotPasswordSchema,
  newPasswordSchema,
  signInErrorCode,
  signUpErrorCode,
  signUpSchema,
  updatePasswordErrorCode,
} from "./schemas";

const valid = {
  displayName: " Aziza K. ",
  email: " Aziza@Example.TEST ",
  password: "correct-horse-battery-9",
  residenceCountry: "UZ",
  birthYear: "1990",
  birthMonth: "5",
  termsAccepted: true as const,
};

describe("signUpSchema", () => {
  it("normalises a valid sign-up", () => {
    const data = signUpSchema.parse(valid);
    expect(data).toMatchObject({ displayName: "Aziza K.", email: "aziza@example.test" });
    expect(birthMonthValue(data)).toBe("1990-05");
  });

  it.each([
    ["password", "short", "passwordTooShort"],
    ["residenceCountry", "XX", "countryRequired"],
    ["birthMonth", "13", "birthMonthRequired"],
    ["email", "not-an-email", "emailInvalid"],
    ["displayName", "   ", "displayNameRequired"],
  ])("rejects a bad %s", (field, value, message) => {
    const result = signUpSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it("requires the terms to be accepted", () => {
    const result = signUpSchema.safeParse({ ...valid, termsAccepted: false });
    expect(result.error?.issues[0]?.message).toBe("termsRequired");
  });

  it("refuses a birth month in the future", () => {
    const next = new Date();
    next.setUTCMonth(next.getUTCMonth() + 1);
    const result = signUpSchema.safeParse({
      ...valid,
      birthYear: String(next.getUTCFullYear()),
      birthMonth: String(next.getUTCMonth() + 1),
    });
    expect(result.error?.issues[0]?.message).toBe("birthMonthRequired");
  });
});

describe("error codes", () => {
  it("maps database refusals from the auth hook", () => {
    expect(signUpErrorCode("registration_refused:country_not_reviewed")).toBe(
      "countryNotAvailable",
    );
    expect(signUpErrorCode("registration_refused:below_consent_age")).toBe("belowConsentAge");
    expect(signUpErrorCode("something else", "over_email_send_rate_limit")).toBe("rateLimited");
    expect(signUpErrorCode("boom")).toBe("unexpected");
  });

  it("never tells which part of a sign-in was wrong", () => {
    expect(signInErrorCode("invalid_credentials")).toBe("invalidCredentials");
    expect(signInErrorCode("user_not_found")).toBe("unexpected");
  });
});

describe("routes", () => {
  it("splits the locale from the path", () => {
    expect(splitLocale("/en/dashboard")).toEqual({ locale: "en", rest: "/dashboard" });
    expect(splitLocale("/ar")).toEqual({ locale: "ar", rest: "/" });
  });

  it("protects app pages and nothing else", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/dashboard/x")).toBe(true);
    expect(isProtectedPath("/languages")).toBe(true);
    expect(isProtectedPath("/settings")).toBe(true);
    expect(isProtectedPath("/dashboards")).toBe(false);
    expect(isProtectedPath("/sign-in")).toBe(false);
    expect(isGuestOnlyPath("/sign-up")).toBe(true);
    expect(isGuestOnlyPath("/link-expired")).toBe(false);
  });
});

describe("countries", () => {
  it("has unique ISO codes and localised, sorted names", () => {
    expect(new Set(countryCodes).size).toBe(countryCodes.length);
    const ru = countryOptions("ru");
    expect(ru.find((c) => c.code === "UZ")?.name).toBe("Узбекистан");
    expect(ru.length).toBe(countryCodes.length);
  });
});

describe("password reset", () => {
  it("requires the new password twice, identically", () => {
    expect(
      newPasswordSchema.safeParse({ password: "long-enough-1", confirm: "long-enough-1" }).success,
    ).toBe(true);
    const differ = newPasswordSchema.safeParse({ password: "long-enough-1", confirm: "other" });
    expect(differ.success).toBe(false);
    expect(differ.error?.issues[0]).toMatchObject({
      path: ["confirm"],
      message: "passwordsDiffer",
    });
    const short = newPasswordSchema.safeParse({ password: "short", confirm: "short" });
    expect(short.error?.issues[0]?.message).toBe("passwordTooShort");
  });

  it("normalises the reset email", () => {
    expect(forgotPasswordSchema.parse({ email: "  Aziza@Example.COM " }).email).toBe(
      "aziza@example.com",
    );
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("maps Supabase errors from updateUser", () => {
    expect(updatePasswordErrorCode("same_password")).toBe("samePassword");
    expect(updatePasswordErrorCode("weak_password")).toBe("weakPassword");
    expect(updatePasswordErrorCode("session_not_found")).toBe("recoveryExpired");
    expect(updatePasswordErrorCode("reauthentication_needed")).toBe("recoveryExpired");
    expect(updatePasswordErrorCode(undefined)).toBe("unexpected");
  });

  it("accepts only a session opened by an email link within the last hour", () => {
    const now = 2_000_000_000;
    const recovery = (age: number) => [{ method: "otp", timestamp: now - age }];
    expect(hasRecentRecovery(recovery(0), now)).toBe(true);
    expect(hasRecentRecovery(recovery(recoveryWindowSeconds - 1), now)).toBe(true);
    expect(hasRecentRecovery(recovery(recoveryWindowSeconds), now)).toBe(false);
    expect(hasRecentRecovery(recovery(-3600), now)).toBe(false);
    expect(hasRecentRecovery([{ method: "password", timestamp: now }], now)).toBe(false);
    expect(hasRecentRecovery([{ method: "recovery", timestamp: now }], now)).toBe(true);
    expect(hasRecentRecovery([{ method: "oauth", timestamp: now }], now)).toBe(false);
    expect(hasRecentRecovery([{ method: "totp", timestamp: now }], now)).toBe(false);
    expect(hasRecentRecovery(undefined, now)).toBe(false);
    expect(hasRecentRecovery(["recovery"], now)).toBe(false);
    expect(
      hasRecentRecovery(
        [
          { method: "password", timestamp: now },
          { method: "otp", timestamp: now - 60 },
        ],
        now,
      ),
    ).toBe(true);
  });

  it("keeps the reset form for guests and the new-password form open to recovery sessions", () => {
    expect(isGuestOnlyPath("/forgot-password")).toBe(true);
    expect(isGuestOnlyPath(resetPasswordPath)).toBe(false);
    expect(isProtectedPath(resetPasswordPath)).toBe(false);
  });
});

describe("eligibility step", () => {
  const declaration = {
    residenceCountry: "UZ",
    birthYear: "1990",
    birthMonth: "5",
    termsAccepted: true as const,
  };

  it("accepts the same declaration as sign-up", () => {
    const data = declarationSchema.parse(declaration);
    expect(birthMonthValue(data)).toBe("1990-05");
  });

  it("refuses a missing country, a future month and unaccepted terms", () => {
    const year = new Date().getUTCFullYear();
    const result = declarationSchema.safeParse({
      residenceCountry: "",
      birthYear: String(year + 1),
      birthMonth: "1",
      termsAccepted: false,
    });
    const messages = Object.fromEntries(
      (result.error?.issues ?? []).map((issue) => [String(issue.path[0]), issue.message]),
    );
    expect(messages).toMatchObject({
      residenceCountry: "countryRequired",
      termsAccepted: "termsRequired",
    });
  });

  it("maps results that keep the account pending", () => {
    expect(eligibilityErrorCode("terms_not_accepted")).toBe("termsRequired");
    expect(eligibilityErrorCode("invalid_declaration")).toBe("invalidDeclaration");
    expect(eligibilityErrorCode("something_new")).toBe("unexpected");
  });
});
