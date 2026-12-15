import { getTranslations } from "next-intl/server";
import { ErrorState } from "@/components/patterns/error-state";
import { getAccountSettings } from "../../account";
import { goalChoices, isTheme, timezoneChoices } from "../../settings";
import { SettingsForm } from "./settings-form";

/** The settings page body: the stored values, read through RLS, in an editable form. */
export async function SettingsPanel() {
  const t = await getTranslations("Settings");
  const settings = await getAccountSettings();
  if (!settings) {
    return <ErrorState title={t("loadFailedTitle")} description={t("loadFailedBody")} />;
  }
  return (
    <SettingsForm
      defaults={{
        displayName: settings.displayName,
        uiLocale: settings.uiLocale,
        theme: isTheme(settings.theme) ? settings.theme : "system",
        timezone: settings.timezone,
        dailyGoalMinutes: String(settings.dailyGoalMinutes),
      }}
      goals={goalChoices(settings.dailyGoalMinutes)}
      timezones={timezoneChoices(Intl.supportedValuesOf("timeZone"), settings.timezone)}
    />
  );
}
