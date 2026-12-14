/**
 * Interface locales. All 13 are declared with their writing direction; only `enabledLocales`
 * are routable. A locale is enabled once its message catalog exists and has been reviewed
 * (task 1.7 adds the catalogs).
 */
export const interfaceLocales = {
  en: { dir: "ltr", nativeName: "English" },
  ru: { dir: "ltr", nativeName: "Русский" },
  uz: { dir: "ltr", nativeName: "Oʻzbekcha" },
  de: { dir: "ltr", nativeName: "Deutsch" },
  es: { dir: "ltr", nativeName: "Español" },
  fr: { dir: "ltr", nativeName: "Français" },
  ar: { dir: "rtl", nativeName: "العربية" },
  zh: { dir: "ltr", nativeName: "中文" },
  ko: { dir: "ltr", nativeName: "한국어" },
  ja: { dir: "ltr", nativeName: "日本語" },
  pt: { dir: "ltr", nativeName: "Português" },
  tr: { dir: "ltr", nativeName: "Türkçe" },
  it: { dir: "ltr", nativeName: "Italiano" },
} as const satisfies Record<string, { dir: "ltr" | "rtl"; nativeName: string }>;

export type InterfaceLocale = keyof typeof interfaceLocales;

export const defaultLocale = "en" satisfies InterfaceLocale;

export const enabledLocales = ["en"] as const satisfies readonly InterfaceLocale[];
export type EnabledLocale = (typeof enabledLocales)[number];

export function isEnabledLocale(value: unknown): value is EnabledLocale {
  return typeof value === "string" && (enabledLocales as readonly string[]).includes(value);
}

export function localeDirection(locale: InterfaceLocale): "ltr" | "rtl" {
  return interfaceLocales[locale].dir;
}

/**
 * Looks like a locale tag ("de", "pt-BR"), whether or not we serve it. Only two-letter
 * languages: three-letter segments are more likely page names ("faq") than locales.
 */
const LOCALE_TAG = /^[a-z]{2}(?:-[A-Z]{2}|-[A-Z][a-z]{3})?$/;

/**
 * For a path whose first segment looks like a locale we do not serve, returns the same path
 * under the default locale ("/xx/dashboard" -> "/en/dashboard"). Returns null otherwise, so
 * the i18n middleware handles the request normally.
 */
export function redirectForUnknownLocale(pathname: string): string | null {
  const [, first, ...rest] = pathname.split("/");
  if (!first || !LOCALE_TAG.test(first) || isEnabledLocale(first)) return null;
  return `/${defaultLocale}${rest.length ? `/${rest.join("/")}` : ""}`;
}
