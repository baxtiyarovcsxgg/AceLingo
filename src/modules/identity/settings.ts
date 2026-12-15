import { z } from "zod";
import { isEnabledLocale } from "@/modules/i18n";
import { dailyGoalOptions } from "./onboarding";

/**
 * Account settings (task 1.21): what the user edits on the settings page. These mirror the
 * database checks on `profiles` and `user_settings`, which have the last word.
 */
export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (themes as readonly string[]).includes(value);
}

/** Messages are keys under `Settings.errors`. */
export const settingsSchema = z.object({
  displayName: z.string().trim().min(1, "displayNameRequired").max(80, "displayNameTooLong"),
  uiLocale: z.string().refine(isEnabledLocale, "localeInvalid"),
  theme: z.enum(themes, "themeInvalid"),
  timezone: z.string().min(1, "timezoneInvalid").max(64, "timezoneInvalid"),
  dailyGoalMinutes: z.coerce
    .number<string>()
    .int("goalRequired")
    .min(5, "goalRequired")
    .max(240, "goalRequired"),
});
export type SettingsInput = z.input<typeof settingsSchema>;
export type SettingsData = z.output<typeof settingsSchema>;

/** The goal choices offered, with the stored value added when it is not one of them. */
export function goalChoices(current: number): number[] {
  const options: number[] = [...dailyGoalOptions];
  if (!options.includes(current)) options.push(current);
  return options.sort((a, b) => a - b);
}

/** The time zones offered: the runtime's list, plus UTC and the stored zone if missing. */
export function timezoneChoices(available: readonly string[], current: string): string[] {
  const zones = new Set(available);
  zones.add("UTC");
  zones.add(current);
  return [...zones].sort();
}

/** "America/Argentina/Buenos_Aires" -> "America/Argentina/Buenos Aires". */
export function timezoneLabel(zone: string) {
  return zone.replaceAll("_", " ");
}
