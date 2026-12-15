import type { ServerClient } from "@/lib/supabase/server";
import { type EnabledLocale, isEnabledLocale } from "@/modules/i18n";
import { isTheme, type Theme } from "./settings";

/**
 * What a sign-in applies from the user's settings (ADR 0030): the interface language the app
 * opens in, and the theme for this device. Null when there is nothing usable, for example
 * while an authenticator code is still due and RLS hides the settings.
 */
export type SignInPreferences = { locale: EnabledLocale | null; theme: Theme | null };

/** Reads the preferences with the client that just signed in, so its new session applies. */
export async function getSignInPreferences(supabase: ServerClient): Promise<SignInPreferences> {
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return { locale: null, theme: null };
  const { data } = await supabase
    .from("user_settings")
    .select("ui_locale, theme")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    locale: isEnabledLocale(data?.ui_locale) ? data.ui_locale : null,
    theme: isTheme(data?.theme) ? data.theme : null,
  };
}
