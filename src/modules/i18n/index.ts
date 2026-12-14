/**
 * Public API of the `i18n` module, safe to import from the proxy.
 *
 * - Locale-aware Link, redirect and router hooks live in `@/modules/i18n/navigation`, a
 *   second entry point, because they pull in server-only next-intl code.
 * - `request.ts` is not exported at all: only the next-intl plugin loads it.
 */
export {
  defaultLocale,
  enabledLocales,
  interfaceLocales,
  isEnabledLocale,
  localeDirection,
  redirectForUnknownLocale,
  type EnabledLocale,
  type InterfaceLocale,
} from "./locales";
export { routing } from "./routing";
