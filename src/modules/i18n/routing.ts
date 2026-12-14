import { defineRouting } from "next-intl/routing";
import { defaultLocale, enabledLocales } from "./locales";

/** The interface locale is always the first URL segment: /en/..., /ru/... */
export const routing = defineRouting({
  locales: enabledLocales,
  defaultLocale,
  localePrefix: "always",
});
