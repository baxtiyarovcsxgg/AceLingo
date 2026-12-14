import { getTranslations } from "next-intl/server";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { LocaleSwitcher } from "@/modules/i18n/components/locale-switcher";

/** Language and theme pickers shared by every shell. */
export async function HeaderControls() {
  const t = await getTranslations("Common");
  return (
    <div className="flex items-center gap-2">
      <LocaleSwitcher label={t("language")} />
      <ThemeSwitcher
        compact
        label={t("theme")}
        optionLabels={{ light: t("themeLight"), dark: t("themeDark"), system: t("themeSystem") }}
      />
    </div>
  );
}
