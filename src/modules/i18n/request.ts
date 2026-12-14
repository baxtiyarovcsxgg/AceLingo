import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, isEnabledLocale } from "./locales";
import { type Messages, withFallback } from "./messages";

async function loadCatalog(locale: string): Promise<Messages> {
  return (await import(`../../../messages/${locale}.json`)).default as Messages;
}

/**
 * Per-request i18n configuration, loaded by the next-intl plugin (next.config.ts).
 * The locale comes from the root [locale] segment via next/root-params, so pages and layouts
 * render statically without calling setRequestLocale. Untranslated keys fall back to English.
 */
export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? (await rootParams.locale());
  if (!isEnabledLocale(requested)) notFound();

  const english = await loadCatalog(defaultLocale);
  const messages =
    requested === defaultLocale ? english : withFallback(english, await loadCatalog(requested));

  return { locale: requested, messages };
});
