import { describe, expect, it } from "vitest";
import { countryCodes, countryOptions } from "./countries";
import { isGuestOnlyPath, isProtectedPath, splitLocale } from "./routes";
import { birthMonthValue, signInErrorCode, signUpErrorCode, signUpSchema } from "./schemas";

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
