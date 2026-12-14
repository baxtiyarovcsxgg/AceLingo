import { describe, expect, it } from "vitest";
import {
  defaultLocale,
  enabledLocales,
  interfaceLocales,
  localeDirection,
  redirectForUnknownLocale,
} from "./locales";

describe("interface locales", () => {
  it("declares the 13 interface languages", () => {
    expect(Object.keys(interfaceLocales).sort()).toEqual(
      ["ar", "de", "en", "es", "fr", "it", "ja", "ko", "pt", "ru", "tr", "uz", "zh"].sort(),
    );
  });

  it("marks only Arabic as right to left", () => {
    const rtl = Object.keys(interfaceLocales).filter(
      (l) => localeDirection(l as keyof typeof interfaceLocales) === "rtl",
    );
    expect(rtl).toEqual(["ar"]);
  });

  it("enables the default locale", () => {
    expect(enabledLocales).toContain(defaultLocale);
  });
});

describe("redirectForUnknownLocale", () => {
  it.each([
    ["/xx", "/en"],
    ["/xx/", "/en/"],
    ["/pl/dashboard", "/en/dashboard"],
    ["/pt-BR/settings/profile", "/en/settings/profile"],
    ["/uz-Cyrl/dashboard", "/en/dashboard"],
  ])("sends %s to %s", (from, to) => {
    expect(redirectForUnknownLocale(from)).toBe(to);
  });

  it.each([
    "/",
    "/en",
    "/en/dashboard",
    "/dev/ui",
    "/api/v1/health",
    "/Dashboard",
    "/settings",
    "/faq",
  ])("leaves %s to the i18n middleware", (path) => {
    expect(redirectForUnknownLocale(path)).toBeNull();
  });
});
