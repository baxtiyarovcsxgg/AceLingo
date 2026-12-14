import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";
import { getRequestConfig } from "next-intl/server";
import { isEnabledLocale } from "./locales";

/**
 * Per-request i18n configuration, loaded by the next-intl plugin (next.config.ts).
 * The locale comes from the root [locale] segment via next/root-params, so pages and layouts
 * render statically without calling setRequestLocale.
 */
export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? (await rootParams.locale());
  if (!isEnabledLocale(requested)) notFound();

  return {
    locale: requested,
    messages: (await import(`../../../messages/${requested}.json`)).default,
  };
});
