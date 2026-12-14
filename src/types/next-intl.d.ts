import type en from "../../messages/en.json";
import type { EnabledLocale } from "@/modules/i18n";

// Typed keys: `t("Home.missing")` is a TypeScript error, so CI fails when code uses a key
// that the English source catalog does not define.
declare module "next-intl" {
  interface AppConfig {
    Locale: EnabledLocale;
    Messages: typeof en;
  }
}
