"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { enabledLocales, interfaceLocales } from "@/modules/i18n";
import { saveSettings } from "../../actions";
import {
  type SettingsData,
  type SettingsInput,
  settingsSchema,
  themes,
  timezoneLabel,
} from "../../settings";

/**
 * Name, interface language, theme, time zone and daily goal. The theme is applied at once on
 * this device; the stored value is the account's default.
 */
export function SettingsForm({
  defaults,
  goals,
  timezones,
}: {
  defaults: SettingsInput;
  goals: number[];
  timezones: string[];
}) {
  const t = useTranslations("Settings");
  const te = useTranslations("Settings.errors");
  const errorText = (key: string | undefined) =>
    key ? (te.has(key as never) ? te(key as never) : te("unexpected")) : undefined;
  const locale = useLocale();
  const { theme: activeTheme, setTheme } = useTheme();
  const id = useId();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<SettingsInput, unknown, SettingsData>({
    resolver: zodResolver(settingsSchema),
    mode: "onTouched",
    defaultValues: defaults,
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((data) => {
    setError(undefined);
    setSaved(false);
    startTransition(async () => {
      const previousTheme = activeTheme;
      setTheme(data.theme);
      const result = await saveSettings(form.getValues(), locale);
      if (result.ok) {
        form.reset(form.getValues());
        setSaved(true);
        return;
      }
      if (previousTheme) setTheme(previousTheme);
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof SettingsInput, { message });
      }
      setError(result.error);
    });
  });

  const f = (field: string) => `${id}-${field}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-8" aria-busy={pending}>
      <FormError message={errorText(error)} />

      <section aria-labelledby={f("profile")} className="flex flex-col gap-5">
        <h2 id={f("profile")} className="text-lg font-semibold">
          {t("profileTitle")}
        </h2>
        <Field
          id={f("name")}
          label={t("displayName")}
          hint={t("displayNameHint")}
          error={errorText(errors.displayName?.message)}
        >
          <Input
            id={f("name")}
            autoComplete="nickname"
            {...describedBy(f("name"), errors.displayName?.message, true)}
            {...form.register("displayName")}
          />
        </Field>
      </section>

      <section aria-labelledby={f("preferences")} className="flex flex-col gap-5">
        <h2 id={f("preferences")} className="text-lg font-semibold">
          {t("preferencesTitle")}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id={f("locale")}
            label={t("interfaceLanguage")}
            error={errorText(errors.uiLocale?.message)}
          >
            <select
              id={f("locale")}
              className={selectClassName}
              {...describedBy(f("locale"), errors.uiLocale?.message)}
              {...form.register("uiLocale")}
            >
              {enabledLocales.map((code) => (
                <option key={code} value={code} lang={code}>
                  {interfaceLocales[code].nativeName}
                </option>
              ))}
            </select>
          </Field>
          <Field id={f("theme")} label={t("theme")} error={errorText(errors.theme?.message)}>
            <select
              id={f("theme")}
              className={selectClassName}
              {...describedBy(f("theme"), errors.theme?.message)}
              {...form.register("theme")}
            >
              {themes.map((theme) => (
                <option key={theme} value={theme}>
                  {t(`themes.${theme}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={f("timezone")}
            label={t("timezone")}
            hint={t("timezoneHint")}
            error={errorText(errors.timezone?.message)}
          >
            <select
              id={f("timezone")}
              className={selectClassName}
              {...describedBy(f("timezone"), errors.timezone?.message, true)}
              {...form.register("timezone")}
            >
              {timezones.map((zone) => (
                <option key={zone} value={zone}>
                  {timezoneLabel(zone)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={f("goal")}
            label={t("dailyGoal")}
            hint={t("dailyGoalHint")}
            error={errorText(errors.dailyGoalMinutes?.message)}
          >
            <select
              id={f("goal")}
              className={selectClassName}
              {...describedBy(f("goal"), errors.dailyGoalMinutes?.message, true)}
              {...form.register("dailyGoalMinutes")}
            >
              {goals.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {t("minutesPerDay", { minutes })}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("save")}
        </Button>
        <p role="status" className="text-sm text-success empty:hidden">
          {saved ? t("saved") : null}
        </p>
      </div>
    </form>
  );
}
